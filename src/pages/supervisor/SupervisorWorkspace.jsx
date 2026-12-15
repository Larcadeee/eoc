// src/pages/supervisor/SupervisorWorkspace.jsx
import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../services/supabase/client';
import { useAuth } from '../../context/AuthContext';
import ButuanDisasterMap from '../../components/map/ButuanDisasterMap';
import { TransactionHistoryTab } from '../../components/sitrep/SitRepHistoryViews';
import ReportVersionSection from '../../components/sitrep/ReportVersionSection';
import { logTransaction, createVersionSnapshot } from '../../services/sitrepAuditService';
import { getIncidentData } from '../../services/incidentDataService';
import { generateSitRepPdf } from '../../services/sitrepPdfService';
import SitRepPdfPreview from '../../components/sitrep/SitRepPdfPreview';

export default function SupervisorWorkspace() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [sitrep, setSitrep] = useState(null);
  const [cases, setCases] = useState([]);
  const [entries, setEntries] = useState({});
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState('MAP'); // 'MAP' | 'REVIEW' | 'CASES' | 'VERSIONS' | 'AUDIT'
  const [statusMsg, setStatusMsg] = useState({ text: '', type: '' });
  const [showActionsMenu, setShowActionsMenu] = useState(false);

  // PDF Generation state
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [pdfError, setPdfError] = useState(null);

  // Historical PDF state (for version history)
  const [historicalPdfUrl, setHistoricalPdfUrl] = useState(null);
  const [historicalPdfVersion, setHistoricalPdfVersion] = useState(null);

  // Object URLs are owned here and revoked only on unmount or replacement.
  const pdfBlobUrlRef = useRef(null);
  const historicalPdfUrlRef = useRef(null);

  useEffect(() => () => {
    if (pdfBlobUrlRef.current) {
      URL.revokeObjectURL(pdfBlobUrlRef.current);
      pdfBlobUrlRef.current = null;
    }
    if (historicalPdfUrlRef.current) {
      URL.revokeObjectURL(historicalPdfUrlRef.current);
      historicalPdfUrlRef.current = null;
    }
  }, []);

  const handleGeneratePdf = useCallback(async () => {
    if (!sitrep) return;
    setPdfGenerating(true);
    setPdfError(null);
    try {
      const pdfBytes = await generateSitRepPdf(sitrep, entries, profile || user);
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      if (pdfBlobUrlRef.current) {
        URL.revokeObjectURL(pdfBlobUrlRef.current);
      }
      pdfBlobUrlRef.current = url;
      setPdfBlobUrl(url);

      // Regenerating means "show the current document", so drop any
      // historical preview and release its URL.
      if (historicalPdfUrlRef.current) {
        URL.revokeObjectURL(historicalPdfUrlRef.current);
        historicalPdfUrlRef.current = null;
      }
      setHistoricalPdfUrl(null);
      setHistoricalPdfVersion(null);
    } catch (err) {
      console.error('PDF generation error:', err);
      setPdfError(err.message);
      setStatusMsg({ text: `PDF generation failed: ${err.message}`, type: 'error' });
    } finally {
      setPdfGenerating(false);
    }
  }, [sitrep, entries, profile, user]);

  const clearHistoricalPdf = useCallback(() => {
    if (historicalPdfUrlRef.current) {
      URL.revokeObjectURL(historicalPdfUrlRef.current);
      historicalPdfUrlRef.current = null;
    }
    setHistoricalPdfUrl(null);
    setHistoricalPdfVersion(null);
    setPdfError(null);
    // No current document in memory yet (for example the user opened the
    // Version tab before Review) — build one so "Back to Current" works.
    if (!pdfBlobUrlRef.current) {
      handleGeneratePdf();
    }
  }, [handleGeneratePdf]);

  const handleLoadHistoricalPdf = useCallback((url, versionNumber) => {
    if (!url) return;
    // The parent takes ownership of the URL handed over by the version list.
    if (historicalPdfUrlRef.current && historicalPdfUrlRef.current !== url) {
      URL.revokeObjectURL(historicalPdfUrlRef.current);
    }
    historicalPdfUrlRef.current = url;
    setHistoricalPdfUrl(url);
    setHistoricalPdfVersion(versionNumber);
    setPdfError(null);
    setActiveTab('REVIEW');
  }, []);

  const loadWorkspaceData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Situation Report and Master Incident
      const { data: rep, error: repErr } = await supabase
        .from('situation_reports')
        .select(`*, incidents (*)`)
        .eq('id', id)
        .single();

      if (repErr) throw repErr;
      setSitrep(rep);

      // 2. Fetch Granular Incident Cases
      const { data: caseRows, error: caseErr } = await supabase
        .from('incident_cases')
        .select('*')
        .eq('sitrep_id', id)
        .order('created_at', { ascending: true });

      if (!caseErr) setCases(caseRows || []);

      // 3. Fetch Unified Incident Data
      let incidentData = null;
      try {
        incidentData = await getIncidentData(id);
      } catch (dataErr) {
        // Table might not exist yet
        console.warn('incident_data table not available:', dataErr.message);
      }

      if (incidentData) {
        // Convert to entries format for backward compatibility with UI
        const map = {
          CDRRMD: {
            sitrep_id: id,
            department: 'CDRRMD',
            status: incidentData.status || 'NOT_STARTED',
            data: incidentData,
            corrections_note: incidentData.corrections_note || ''
          }
        };
        setEntries(map);
      }
    } catch (err) {
      console.error(err);
      setStatusMsg({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspaceData();
  }, [id]);

  // Supervisor Action: Return for Correction
  const handleReturnForCorrection = async () => {
    const note = prompt('Specify what information or metrics need correction:');
    if (!note) return;

    setProcessing(true);
    try {
      await supabase
        .from('situation_reports')
        .update({
          workflow_stage: 'NEEDS_CORRECTION',
          corrections_note: note,
          status: 'DRAFT',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      await logTransaction({
        sitrepId: id,
        incidentId: sitrep.incident_id,
        versionNumber: sitrep.current_version,
        user,
        profile,
        action: 'RETURNED_FOR_CORRECTION',
        remarks: note,
      });

      setStatusMsg({
        text: 'Report returned to Encoders with correction instructions.',
        type: 'success',
      });
      loadWorkspaceData();
    } catch (err) {
      setStatusMsg({ text: err.message, type: 'error' });
    } finally {
      setProcessing(false);
    }
  };

  // Supervisor Action: Officially Approve & Publish SitRep
  const handleApproveSitRep = async () => {
    if (!window.confirm('Confirm official approval of this SitRep?')) return;

    setProcessing(true);
    try {
      const nextVer = await createVersionSnapshot({
        sitrepId: id,
        currentVersion: sitrep.current_version || 1,
        label: `Version ${(sitrep.current_version || 1) + 1} - Official Supervisor Approved Version`,
        stage: 'APPROVED',
        snapshotData: { sitrep, cases, entries, approved_at: new Date().toISOString() },
        user,
        profile,
        entries,
        sitrep
      });

      await supabase
        .from('situation_reports')
        .update({
          workflow_stage: 'APPROVED',
          status: 'APPROVED',
          final_approved_at: new Date().toISOString(),
          approved_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      setStatusMsg({
        text: `SitRep officially approved and finalized as Version ${nextVer}.`,
        type: 'success',
      });
      loadWorkspaceData();
    } catch (err) {
      setStatusMsg({ text: err.message, type: 'error' });
    } finally {
      setProcessing(false);
    }
  };

  const handleTabChange = useCallback((nextTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'REVIEW') {
      handleGeneratePdf();
    }
  }, [handleGeneratePdf]);

  if (loading) {
    return <div className="p-8 text-center text-slate-500 font-medium">Loading Supervisor Workspace...</div>;
  }

  const totalFam = cases.reduce((sum, c) => sum + (Number(c.family) || 0), 0);
  const totalInd = cases.reduce((sum, c) => sum + (Number(c.individual) || 0), 0);
  const completedDepts = Object.values(entries).filter((e) => e.status === 'COMPLETED').length;

  return (
    <div className="min-h-screen p-6 sm:p-8 print:p-0 print:bg-white font-sans">
      <div className="max-w-7xl mx-auto space-y-6 print:max-w-none print:m-0 print:space-y-0">

        {/* Supervisor Top Action Bar - HIDDEN ON PRINT */}
        <header className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between md:items-center gap-4 print:hidden">
          <div>
            <button
              onClick={() => navigate(-1)}
              className="text-xs font-semibold text-blue-600 hover:underline mb-1"
            >
              ← Back to Supervisor Roster
            </button>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-slate-900">
                Supervisor Desk • SitRep #{sitrep?.report_number}: {sitrep?.incidents?.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative" id="actions-menu">
              <button
                type="button"
                onClick={() => setShowActionsMenu(!showActionsMenu)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
                aria-expanded={showActionsMenu}
                aria-haspopup="true"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                </svg>
              </button>
              {showActionsMenu && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setShowActionsMenu(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-48 rounded-lg border border-slate-200 bg-white shadow-lg z-20">
                    <div className="py-1">
                      {sitrep?.workflow_stage !== 'APPROVED' && (
                        <>
                          <button
                            type="button"
                            onClick={handleReturnForCorrection}
                            disabled={processing}
                            className="w-full px-4 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Return for Correction
                          </button>
                          <hr className="my-1 border-slate-200" />
                          <button
                            type="button"
                            onClick={handleApproveSitRep}
                            disabled={processing}
                            className="w-full px-4 py-2 text-left text-xs font-semibold text-emerald-600 hover:bg-emerald-50 disabled:opacity-50"
                          >
                            Approve
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
            {sitrep?.workflow_stage !== 'APPROVED' && (
              <button
                onClick={handleApproveSitRep}
                disabled={processing}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
              >
                Approve
              </button>
            )}
          </div>
        </header>

        {/* Correction Feedback Notice - HIDDEN ON PRINT */}
        {sitrep?.workflow_stage === 'NEEDS_CORRECTION' && sitrep?.corrections_note && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl text-xs flex items-start gap-3 print:hidden">
            <span className="text-base font-bold">⚠️</span>
            <div>
              <p className="font-bold uppercase tracking-wider">Active Supervisor Correction Note</p>
              <p className="mt-0.5 text-rose-700 leading-relaxed">{sitrep.corrections_note}</p>
            </div>
          </div>
        )}

        {statusMsg.text && (
          <div
            className={`p-3 rounded-lg text-xs font-medium border print:hidden ${
              statusMsg.type === 'error'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Navigation Tabs - HIDDEN ON PRINT */}
        <div className="flex border-b border-slate-200 bg-white px-4 rounded-t-xl gap-2 overflow-x-auto text-xs font-bold print:hidden">
          <button
            onClick={() => handleTabChange('MAP')}
            className={`py-3 px-3.5 border-b-2 transition-colors ${
              activeTab === 'MAP'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            🗺️ Operational GIS Map
          </button>
          <button
            onClick={() => handleTabChange('REVIEW')}
            className={`py-3 px-3.5 border-b-2 transition-colors ${
              activeTab === 'REVIEW'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            DROMIC SitRep Review & PDF
          </button>
          <button
            onClick={() => handleTabChange('CASES')}
            className={`py-3 px-3.5 border-b-2 transition-colors ${
              activeTab === 'CASES'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Granular Cases Roster ({cases.length})
          </button>
          <button
            onClick={() => handleTabChange('VERSIONS')}
            className={`py-3 px-3.5 border-b-2 transition-colors ${
              activeTab === 'VERSIONS'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Version History
          </button>
          <button
            onClick={() => handleTabChange('AUDIT')}
            className={`py-3 px-3.5 border-b-2 transition-colors ${
              activeTab === 'AUDIT'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Audit Trail (Last 10)
          </button>
        </div>

        {/* TAB 1: OPERATIONAL GIS MAP */}
        {activeTab === 'MAP' && (
          <div className="space-y-4 print:hidden">
            {/* KPI Cards Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-slate-500 block uppercase text-[10px] font-semibold">Incident Type</span>
                <span className="font-bold text-slate-900 text-sm">{sitrep?.incidents?.incident_type || 'TYPHOON'}</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-slate-500 block uppercase text-[10px] font-semibold">Plotted Incident Hotspots</span>
                <span className="font-bold text-blue-700 text-sm">{cases.length} Entries</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-slate-500 block uppercase text-[10px] font-semibold">Displaced Families</span>
                <span className="font-bold text-purple-700 text-sm">{totalFam.toLocaleString()}</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-slate-500 block uppercase text-[10px] font-semibold">Displaced Individuals</span>
                <span className="font-bold text-emerald-700 text-sm">{totalInd.toLocaleString()}</span>
              </div>
            </div>

            {/* Boundary.json Interactive Leaflet Map */}
            <ButuanDisasterMap cases={cases} />
          </div>
        )}

        {/* TAB 2: DROMIC REVIEW & PDF EXPORT */}
        {activeTab === 'REVIEW' && (
          <div className="space-y-4">
            {pdfBlobUrl || historicalPdfUrl ? (
              <>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm print:hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {historicalPdfVersion && (
                        <span className="text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                          Viewing Version {historicalPdfVersion} (Historical)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {pdfError && (
                        <span className="text-xs text-rose-600">Error: {pdfError}</span>
                      )}
                      {historicalPdfVersion && (
                        <button
                          type="button"
                          onClick={clearHistoricalPdf}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 underline"
                        >
                          Back to Current
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleGeneratePdf}
                        disabled={pdfGenerating}
                        className="px-3 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                      >
                        {pdfGenerating ? 'Generating...' : 'Regenerate Current PDF'}
                      </button>
                    </div>
                  </div>
                </div>
                <SitRepPdfPreview
                  pdfUrl={historicalPdfUrl || pdfBlobUrl}
                  fileName={`SitRep_v${historicalPdfVersion || sitrep.current_version || 1}.pdf`}
                  className="h-[700px]"
                  onError={(err) => setPdfError(err.message)}
                  onLoad={() => setPdfError(null)}
                />
              </>
            ) : (
              <div className="flex items-center justify-center h-96 bg-white border border-slate-200 rounded-xl">
                <div className="flex flex-col items-center gap-3 text-slate-600">
                  {pdfGenerating ? (
                    <>
                      <div className="animate-spin rounded-full h-10 w-10 border-3 border-blue-600 border-t-transparent" />
                      <p className="text-sm font-medium">Generating PDF preview...</p>
                      <p className="text-xs text-slate-500">Please wait...</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-medium">No current PDF loaded</p>
                      {pdfError && <p className="text-xs text-rose-600">Error: {pdfError}</p>}
                      <button
                        type="button"
                        onClick={handleGeneratePdf}
                        className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Generate Current PDF
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CASES ROSTER READ-ONLY VIEW */}
        {activeTab === 'CASES' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden p-4 space-y-3">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-sm text-slate-900">Submitted Granular Incident Cases</h3>
              <span className="text-xs text-slate-500">Read-Only Clearance Review</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 font-bold border-b text-slate-700">
                  <tr>
                    <th className="p-2.5">Case ID</th>
                    <th className="p-2.5">Barangay</th>
                    <th className="p-2.5">Type</th>
                    <th className="p-2.5 text-right">Families</th>
                    <th className="p-2.5 text-right">Individuals</th>
                    <th className="p-2.5">Evac Center</th>
                    <th className="p-2.5">Coordinates</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cases.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-4 text-center text-slate-400">No cases recorded.</td>
                    </tr>
                  ) : (
                    cases.map((c, i) => (
                      <tr key={i} className="hover:bg-slate-50/70">
                        <td className="p-2.5 font-mono font-bold text-slate-900">{c.case_number}</td>
                        <td className="p-2.5 font-semibold text-slate-800">{c.barangay}</td>
                        <td className="p-2.5">{c.case_of}</td>
                        <td className="p-2.5 text-right font-mono font-bold">{c.family}</td>
                        <td className="p-2.5 text-right font-mono">{c.individual}</td>
                        <td className="p-2.5">{c.evacuation_center || 'None'}</td>
                        <td className="p-2.5 font-mono text-[11px] text-slate-500">
                          {c.latitude ? `${c.latitude}, ${c.longitude}` : 'No GPS'}
                        </td>
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: VERSION HISTORY */}
        {activeTab === 'VERSIONS' && (
          <ReportVersionSection
            key={`versions-v${sitrep.current_version || 0}`}
            sitrepId={id}
            onLoadPdfVersion={handleLoadHistoricalPdf}
          />
        )}

        {/* TAB 5: AUDIT TRAIL */}
        {activeTab === 'AUDIT' && <TransactionHistoryTab sitrepId={id} />}

      </div>
    </div>
  );
}