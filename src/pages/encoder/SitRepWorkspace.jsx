// src/pages/encoder/SitRepWorkspace.jsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../services/supabase/client';
import { useAuth } from '../../context/AuthContext';
import IncidentCasesTable from '../../components/sitrep/IncidentCasesTable';
import ReportVersionSection from '../../components/sitrep/ReportVersionSection';
import IncidentInformationSection from '../../components/sitrep/IncidentInformationSection';
import DepartmentDataSection from '../../components/sitrep/DepartmentDataSection';
import SitRepPdfPreview from '../../components/sitrep/SitRepPdfPreview';
import { logTransaction, createVersionSnapshot } from '../../services/sitrepAuditService';
import {
  reportTypeLabel,
  syncDisasterOperations
} from '../../services/reportWorkspaceService';
import { upsertIncidentData } from '../../services/incidentDataService';
import { generateSitRepPdf } from '../../services/sitrepPdfService';

const TABS = [
  { key: 'INPUTS', label: 'Inputs', hint: 'Incident intake and all department data' },
  { key: 'PREVIEW', label: 'Preview', hint: 'Formatted report from the inputs above' },
  { key: 'VERSION', label: 'Version', hint: 'Revisions and transaction history' }
];

export default function SitRepWorkspace() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [sitrep, setSitrep] = useState(null);
  const [cases, setCases] = useState([]);
  const [entries, setEntries] = useState({});
  const [deptData, setDeptData] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('INPUTS');
  const [statusMsg, setStatusMsg] = useState({ text: '', type: '' });
  const [showActionsMenu, setShowActionsMenu] = useState(false);

  // The incident fields shown in Inputs and stored on incidents + situation_reports.
  const [incidentForm, setIncidentForm] = useState({
    title: '',
    reportType: 'SITREP',
    severity: 'MODERATE',
    hazardType: 'OTHER',
    location: '',
    summary: '',
    reportNumber: null
  });

  const casesRef = useRef([]);
  const entriesRef = useRef({});
  const deptDataRef = useRef({});

  const isSupervisor = profile?.role === 'SUPERVISOR' || profile?.role === 'ADMIN';
  const readOnly = sitrep?.workflow_stage === 'APPROVED' && !isSupervisor;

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
    // Version tab before Preview) — build one so "Back to Current" works.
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
    setActiveTab('PREVIEW');
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const { data: rep, error: repErr } = await supabase
        .from('situation_reports')
        .select('*, incidents (*)')
        .eq('id', id)
        .single();
      if (repErr) throw repErr;
      setSitrep(rep);

      const incident = rep.incidents || {};
      setIncidentForm({
        title: incident.title || '',
        reportType: rep.report_type === 'TERMINAL' ? 'TERMINAL' : 'SITREP',
        severity: (incident.severity || 'MODERATE').toUpperCase(),
        hazardType: (incident.incident_type || 'OTHER').toUpperCase(),
        location: incident.location || '',
        summary: rep.summary || incident.description || '',
        reportNumber: rep.report_number
      });

      const { data: caseRows } = await supabase
        .from('incident_cases')
        .select('*')
        .eq('sitrep_id', id)
        .order('created_at', { ascending: true });
      setCases(caseRows || []);
      casesRef.current = caseRows || [];

      const { data: entryRows } = await supabase
        .from('sitrep_department_entries')
        .select('*')
        .eq('sitrep_id', id);
      // Also load from new unified incident_data table
      let incidentData = null;
      try {
        const { data } = await supabase
          .from('incident_data')
          .select('*')
          .eq('sitrep_id', id)
          .maybeSingle();
        incidentData = data;
      } catch (dataErr) {
        // Table might not exist yet
        console.warn('incident_data table not available:', dataErr.message);
      }
      const map = {};
      let consolidatedData = {};
      (entryRows || []).forEach((row) => {
        map[row.department] = row;
        // Merge data from CDRRMD (consolidated) entry
        if (row.department === 'CDRRMD' && row.data) {
          consolidatedData = { ...consolidatedData, ...row.data };
        }
      });
      // Merge with new unified incident data (takes precedence)
      if (incidentData) {
        consolidatedData = { ...consolidatedData, ...incidentData };
        // Ensure CDRRMD entry reflects new data
        map.CDRRMD = {
          sitrep_id: id,
          department: 'CDRRMD',
          status: incidentData.status || 'NOT_STARTED',
          data: incidentData,
          corrections_note: incidentData.corrections_note || ''
        };
      }
      setEntries(map);
      entriesRef.current = map;
      setDeptData(consolidatedData);
      deptDataRef.current = consolidatedData;
    } catch (err) {
      console.error(err);
      setStatusMsg({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Handle consolidated department data changes
  const handleDeptDataChange = useCallback((nextData) => {
    deptDataRef.current = {
      ...deptDataRef.current,
      ...nextData
    };
    setDeptData(deptDataRef.current);
  }, []);

  // Handle consolidated department data save
  const handleDeptDataSaved = useCallback((savedData, savedStatus) => {
    deptDataRef.current = {
      ...deptDataRef.current,
      ...savedData
    };
    setDeptData(deptDataRef.current);
    // Update the CDRRMD entry in entriesRef for preview/version
    entriesRef.current = {
      ...entriesRef.current,
      CDRRMD: {
        sitrep_id: id,
        department: 'CDRRMD',
        data: deptDataRef.current,
        status: savedStatus || 'IN_PROGRESS'
      }
    };
    setEntries(entriesRef.current);
  }, [id]);

  const persistIncident = async () => {
    const title = incidentForm.title.trim();
    if (!title) throw new Error('An incident title is required.');

    const { error: incidentError } = await supabase
      .from('incidents')
      .update({
        title,
        incident_type: incidentForm.hazardType || 'OTHER',
        severity: incidentForm.severity,
        location: incidentForm.location || null,
        description: incidentForm.summary || null
      })
      .eq('id', sitrep.incident_id);
    if (incidentError) throw incidentError;

    const { error: reportError } = await supabase
      .from('situation_reports')
      .update({
        report_type: incidentForm.reportType,
        report_number: incidentForm.reportNumber,
        summary: incidentForm.summary || null,
        last_updated_by: user?.id,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);
    if (reportError) throw reportError;
  };

  const persistCases = async () => {
    const current = casesRef.current.map((row) => ({
      ...row,
      sitrep_id: id,
      incident_id: sitrep.incident_id,
      created_by: row.created_by || user?.id,
      family: Number(row.family) || 0,
      individual: Number(row.individual) || 0,
      idp: Number(row.idp) || 0
    }));

    const existing = current.filter((row) => row.id);
    const added = current.filter((row) => !row.id);

    // Saved rows are updated in place; new rows are inserted without an id.
    if (existing.length > 0) {
      const { error } = await supabase.from('incident_cases').upsert(existing);
      if (error) throw error;
    }
    if (added.length > 0) {
      const stripMeta = (row) => ({
        case_number: row.case_number,
        date: row.date,
        time: row.time,
        barangay: row.barangay,
        purok: row.purok,
        location_landmark: row.location_landmark,
        case_of: row.case_of,
        family: row.family,
        individual: row.individual,
        idp: row.idp,
        evacuation_center: row.evacuation_center,
        evac_type: row.evac_type,
        latitude: row.latitude,
        longitude: row.longitude,
        status: row.status,
        remarks: row.remarks,
        validated_by: row.validated_by,
        sitrep_id: row.sitrep_id,
        incident_id: row.incident_id,
        created_by: row.created_by
      });
      const { error } = await supabase
        .from('incident_cases')
        .insert(added.map(stripMeta));
      if (error) throw error;
    }

    const { data: reloaded } = await supabase
      .from('incident_cases')
      .select('*')
      .eq('sitrep_id', id)
      .order('created_at', { ascending: true });
    setCases(reloaded || []);
    casesRef.current = reloaded || [];

    return reloaded || [];
  };

  const handleDeleteCase = async (caseId) => {
    const { error } = await supabase.from('incident_cases').delete().eq('id', caseId);
    if (error) setStatusMsg({ text: `Case could not be deleted: ${error.message}`, type: 'error' });
  };

  const persistDepartments = async () => {
    // Persist consolidated department data to unified incident_data table
    if (Object.keys(deptDataRef.current).length > 0) {
      await upsertIncidentData(
        id,
        sitrep.incident_id,
        user?.id,
        { ...deptDataRef.current, status: 'IN_PROGRESS' }
      );
    }
  };

  // Save the whole Inputs page as one working draft.
  const handleSaveDraft = async () => {
    if (saving) return;
    setSaving(true);
    setStatusMsg({ text: '', type: '' });
    try {
      await persistIncident();
      const savedCases = await persistCases();
      await persistDepartments();

      const totalFam = savedCases.reduce((acc, row) => acc + (Number(row.family) || 0), 0);
      const totalInd = savedCases.reduce((acc, row) => acc + (Number(row.individual) || 0), 0);
      await supabase
        .from('situation_reports')
        .update({
          affected_families: totalFam,
          affected_individuals: totalInd,
          last_updated_by: user?.id,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      await logTransaction({
        sitrepId: id,
        incidentId: sitrep.incident_id,
        versionNumber: sitrep.current_version,
        user,
        profile,
        action: 'SAVED_DRAFT',
        remarks: 'Inputs saved from the unified intake form'
      });

      const sync = await syncDisasterOperations(id);
      setStatusMsg({
        text: sync.ok
          ? 'All inputs saved and Disaster Operations updated.'
          : `Inputs saved, but Disaster Operations could not be updated: ${sync.message}`,
        type: sync.ok ? 'success' : 'error'
      });
      await loadWorkspace();
    } catch (err) {
      setStatusMsg({ text: `Save failed: ${err.message}`, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (saving) return;
    if (cases.length === 0 && !window.confirm('No incident cases recorded yet. Submit anyway?')) {
      return;
    }

    setSaving(true);
    setStatusMsg({ text: '', type: '' });
    try {
      await persistIncident();
      const savedCases = await persistCases();

      const totalFam = savedCases.reduce((acc, row) => acc + (Number(row.family) || 0), 0);
      const totalInd = savedCases.reduce((acc, row) => acc + (Number(row.individual) || 0), 0);
      await supabase
        .from('situation_reports')
        .update({ affected_families: totalFam, affected_individuals: totalInd })
        .eq('id', id);

      const nextVersion = await createVersionSnapshot({
        sitrepId: id,
        currentVersion: sitrep.current_version || 1,
        label: `Version ${(sitrep.current_version || 1) + 1} - Submitted for Supervisor clearance`,
        stage: 'FOR_REVIEW',
        snapshotData: {
          incident: { ...(sitrep.incidents || {}), title: incidentForm.title },
          reportType: incidentForm.reportType,
          severity: incidentForm.severity,
          cases: savedCases,
          entries: entriesRef.current,
          submitted_at: new Date().toISOString()
        },
        user,
        profile,
        entries: entriesRef.current,
        sitrep
      });

      await supabase
        .from('situation_reports')
        .update({
          workflow_stage: 'FOR_REVIEW',
          status: 'SUBMITTED',
          last_updated_by: user?.id,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      const sync = await syncDisasterOperations(id);
      setStatusMsg({
        text: sync.ok
          ? `Report advanced to Version ${nextVersion} and submitted for supervisor review.`
          : `Report submitted as Version ${nextVersion}, but Disaster Operations could not be updated: ${sync.message}`,
        type: sync.ok ? 'success' : 'error'
      });
      await loadWorkspace();
    } catch (err) {
      setStatusMsg({ text: `Submission failed: ${err.message}`, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleReturnForCorrection = async () => {
    const note = window.prompt('Specify what information or metrics need correction:');
    if (!note) return;

    setSaving(true);
    try {
      await supabase
        .from('situation_reports')
        .update({
          workflow_stage: 'NEEDS_CORRECTION',
          corrections_note: note,
          status: 'DRAFT',
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      await logTransaction({
        sitrepId: id,
        incidentId: sitrep.incident_id,
        versionNumber: sitrep.current_version,
        user,
        profile,
        action: 'RETURNED_FOR_CORRECTION',
        remarks: note
      });

      await syncDisasterOperations(id);
      setStatusMsg({ text: 'Report returned to encoders with correction instructions.', type: 'success' });
      await loadWorkspace();
    } catch (err) {
      setStatusMsg({ text: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleApproveReport = async () => {
    setSaving(true);
    try {
      const nextVersion = await createVersionSnapshot({
        sitrepId: id,
        currentVersion: sitrep.current_version,
        label: `Version ${(sitrep.current_version || 1) + 1} - Official supervisor approved version`,
        stage: 'APPROVED',
        snapshotData: {
          incident: sitrep.incidents,
          reportType: incidentForm.reportType,
          severity: incidentForm.severity,
          cases: casesRef.current,
          entries: entriesRef.current,
          approved_at: new Date().toISOString()
        },
        user,
        profile,
        entries: entriesRef.current,
        sitrep
      });

      await supabase
        .from('situation_reports')
        .update({
          workflow_stage: 'APPROVED',
          status: 'APPROVED',
          final_approved_at: new Date().toISOString(),
          approved_by: user?.id
        })
        .eq('id', id);

      await syncDisasterOperations(id);
      setStatusMsg({ text: `Report officially approved as Version ${nextVersion}.`, type: 'success' });
      await loadWorkspace();
    } catch (err) {
      setStatusMsg({ text: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleTabChange = async (nextTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'PREVIEW') {
      await handleGeneratePdf();
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading report workspace...</div>;
  }

  if (!sitrep) {
    return (
      <div className="p-8 text-center text-slate-500">
        <p>This report could not be loaded.</p>
        <button type="button" onClick={() => navigate(-1)} className="mt-3 text-xs font-semibold text-blue-600 hover:underline">
          Go back
        </button>
      </div>
    );
  }

  const incident = sitrep.incidents || {};
  const reportLabel = reportTypeLabel(incidentForm.reportType);
  const stage = sitrep.workflow_stage || 'DRAFT';

  return (
    <div className="min-h-screen p-4 sm:p-8 print:p-0 print:bg-white">
      <div className="mx-auto max-w-7xl space-y-6 print:max-w-none print:m-0 print:space-y-0">

        {/* Top control bar - hidden on print */}
        <header className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-start print:hidden">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => navigate('/encoder')}
              className="mb-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              ← Back to desk
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-bold text-slate-900">
                {incidentForm.title || incident.title || 'Untitled incident'}
              </h1>
              <span className="rounded border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-bold text-blue-800">
                v{sitrep.current_version || 1}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                      <button
                        type="button"
                        onClick={handleSaveDraft}
                        disabled={saving || readOnly}
                        className="w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {saving ? 'Saving...' : 'Save inputs'}
                      </button>
                      {stage !== 'APPROVED' && (
                        <button
                          type="button"
                          onClick={handleSubmitForReview}
                          disabled={saving || readOnly}
                          className="w-full px-4 py-2 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Submit for review
                        </button>
                      )}
                      {isSupervisor && stage !== 'APPROVED' && (
                        <>
                          <button
                            type="button"
                            onClick={handleReturnForCorrection}
                            disabled={saving}
                            className="w-full px-4 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            Return for correction
                          </button>
                          <hr className="my-1 border-slate-200" />
                          <button
                            type="button"
                            onClick={handleApproveReport}
                            disabled={saving}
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
            {isSupervisor && stage !== 'APPROVED' && (
              <button
                type="button"
                onClick={handleApproveReport}
                disabled={saving}
                className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                Approve
              </button>
            )}
          </div>
        </header>

        {stage === 'NEEDS_CORRECTION' && sitrep.corrections_note && (
          <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 print:hidden">
            <span className="text-base font-bold">⚠</span>
            <div>
              <p className="font-bold uppercase tracking-wider">Supervisor correction notice</p>
              <p className="mt-0.5 leading-relaxed text-rose-700">{sitrep.corrections_note}</p>
            </div>
          </div>
        )}

        {statusMsg.text && (
          <div
            role="status"
            className={`rounded-lg border p-3 text-xs font-medium print:hidden ${
              statusMsg.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Workspace navigation - hidden on print */}
        <nav aria-label="Workspace sections" className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm print:hidden">
          <div className="flex gap-1.5 overflow-x-auto">
            {TABS.map((tab, index) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
                aria-current={activeTab === tab.key ? 'page' : undefined}
                className={`flex min-w-fit flex-1 flex-col items-start gap-0.5 rounded-lg px-4 py-2.5 text-left transition-colors ${
                  activeTab === tab.key ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="text-xs font-bold">
                  {index + 1}. {tab.label}
                </span>
                <span className={`text-[10px] ${activeTab === tab.key ? 'text-blue-100' : 'text-slate-400'}`}>
                  {tab.hint}
                </span>
              </button>
            ))}
          </div>
        </nav>

        {/* 1. Inputs - one continuous page. Kept mounted so unsaved edits survive tab switches. */}
        <div className={activeTab === 'INPUTS' ? 'space-y-5' : 'hidden'} aria-hidden={activeTab !== 'INPUTS'}>
          <IncidentInformationSection
            value={incidentForm}
            onChange={(patch) => setIncidentForm((current) => ({ ...current, ...patch }))}
            readOnly={readOnly}
            reportNumber={sitrep.report_number}
          />

          <IncidentCasesTable
            cases={cases}
            setCases={(next) => {
              casesRef.current = typeof next === 'function' ? next(casesRef.current) : next;
              setCases(casesRef.current);
            }}
            sitrepId={id}
            incidentId={sitrep.incident_id}
            currentVersion={sitrep.current_version}
            user={user}
            profile={profile}
            readOnly={readOnly}
            onDelete={handleDeleteCase}
          />

          <DepartmentDataSection
            sitrepId={id}
            incidentId={sitrep.incident_id}
            isSupervisor={isSupervisor}
            data={deptData}
            status={entries.CDRRMD?.status || 'NOT_STARTED'}
            onDataChange={handleDeptDataChange}
            onSaved={handleDeptDataSaved}
            user={user}
          />
        </div>

        {/* 2. Preview - PDF Preview */}
        {activeTab === 'PREVIEW' && (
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

        {/* 3. Version */}
        {activeTab === 'VERSION' && (
          <ReportVersionSection
            key={`versions-v${sitrep.current_version || 0}`}
            sitrepId={id}
            currentVersion={sitrep.current_version}
            onLoadPdfVersion={handleLoadHistoricalPdf}
          />
        )}
      </div>
    </div>
  );
}
