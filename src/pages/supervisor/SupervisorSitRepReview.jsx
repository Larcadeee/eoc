import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../services/supabase/client';
import { getIncidentData } from '../../services/incidentDataService';
import { generateSitRepPdf } from '../../services/sitrepPdfService';
import SitRepPdfPreview from '../../components/sitrep/SitRepPdfPreview';

const DEPARTMENTS = ['BARANGAY', 'CSWD', 'CGSD', 'CAVD', 'BCWD', 'PAGASA'];

export default function SupervisorSitRepReview() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [sitrep, setSitrep] = useState(null);
  const [entries, setEntries] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('review'); // 'review' | 'pdf'
  const [selectedDept, setSelectedDept] = useState(null);
  const [correctionNote, setCorrectionNote] = useState('');
  const [statusMsg, setStatusMsg] = useState({ text: '', type: '' });
  const [updating, setUpdating] = useState(false);
  
  // PDF Generation state
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [pdfError, setPdfError] = useState(null);

  useEffect(() => {
    fetchReviewData();
  }, [id]);

  // Clean up blob URL on unmount
  useEffect(() => {
    return () => {
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl);
      }
    };
  }, [pdfBlobUrl]);

  const fetchReviewData = async () => {
    try {
      setLoading(true);
      const { data: rep, error: repErr } = await supabase
        .from('situation_reports')
        .select(`*, incidents (title, location)`)
        .eq('id', id)
        .single();

      if (repErr) throw repErr;
      setSitrep(rep);

      // Fetch unified incident data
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

  const handleReturnSection = async () => {
    if (!correctionNote.trim()) {
      alert('Please enter a note explaining what needs correction.');
      return;
    }
    setUpdating(true);
    try {
      const { error } = await supabase
        .from('incident_data')
        .update({
          status: 'NEEDS_CORRECTION',
          corrections_note: correctionNote
        })
        .eq('sitrep_id', id);

      if (error) throw error;
      setStatusMsg({ text: 'Incident data returned for correction.', type: 'success' });
      setSelectedDept(null);
      setCorrectionNote('');
      fetchReviewData();
    } catch (err) {
      setStatusMsg({ text: err.message, type: 'error' });
    } finally {
      setUpdating(false);
    }
  };

  const handleApproveSitRep = async () => {
    setUpdating(true);
    try {
      const { error } = await supabase
        .from('situation_reports')
        .update({
          workflow_status: 'APPROVED',
          status: 'APPROVED',
          approved_at: new Date().toISOString()
        })
        .eq('id', id);

      if (error) throw error;
      setStatusMsg({ text: 'SitRep successfully approved!', type: 'success' });
      fetchReviewData();
    } catch (err) {
      setStatusMsg({ text: err.message, type: 'error' });
    } finally {
      setUpdating(false);
    }
  };

  const handleGeneratePdf = useCallback(async () => {
    if (!sitrep) return;
    setPdfGenerating(true);
    setPdfError(null);
    try {
      const pdfBytes = await generateSitRepPdf(sitrep, entries, {});
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      
      // Revoke previous URL if exists
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl);
      }
      
      setPdfBlobUrl(url);
      setActiveView('pdf');
      setStatusMsg({ text: 'PDF generated successfully', type: 'success' });
    } catch (err) {
      console.error('PDF generation error:', err);
      setPdfError(err.message);
      setStatusMsg({ text: `PDF generation failed: ${err.message}`, type: 'error' });
    } finally {
      setPdfGenerating(false);
    }
  }, [sitrep, entries, pdfBlobUrl]);

  const handlePdfClose = useCallback(() => {
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl(null);
    }
    setActiveView('review');
  }, [pdfBlobUrl]);

  if (loading) {
    return <div className="p-8 text-center text-slate-500 font-medium">Loading Supervisor Review Workspace...</div>;
  }

  const allCompleted = DEPARTMENTS.every((d) => entries[d]?.status === 'COMPLETED');

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm print:hidden">
        <div>
          <button onClick={() => navigate(-1)} className="text-xs font-semibold text-blue-600 hover:underline mb-1">
            ← Back
          </button>
          <h1 className="text-2xl font-bold text-slate-900">
            Supervisor Review Desk: SitRep #{sitrep?.report_number}
          </h1>
          <p className="text-sm text-slate-600">{sitrep?.incidents?.title}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (activeView === 'review') {
                handleGeneratePdf();
              } else {
                handlePdfClose();
              }
            }}
            disabled={pdfGenerating}
            className="px-3.5 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            {activeView === 'review' ? 'Generate PDF Preview' : 'View Department Checklist'}
          </button>

          {sitrep?.workflow_status !== 'APPROVED' && (
            <button
              onClick={handleApproveSitRep}
              disabled={updating || !allCompleted}
              className={`px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm ${
                allCompleted ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-400 cursor-not-allowed'
              }`}
            >
              {allCompleted ? 'Approve SitRep' : 'Awaiting Submissions'}
            </button>
          )}
        </div>
      </div>

      {statusMsg.text && (
        <div
          className={`p-3.5 rounded-lg text-sm font-medium print:hidden ${
            statusMsg.type === 'error'
              ? 'bg-rose-50 border border-rose-200 text-rose-800'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Review View */}
      {activeView === 'review' ? (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h2 className="text-lg font-bold text-slate-800 mb-4">Department Submission Status Checklist</h2>
            <div className="divide-y divide-slate-100">
              {DEPARTMENTS.map((dept) => {
                const entry = entries[dept];
                const st = entry?.status || 'NOT_STARTED';

                let badge = 'bg-slate-100 text-slate-600';
                if (st === 'COMPLETED') badge = 'bg-emerald-100 text-emerald-700';
                if (st === 'IN_PROGRESS') badge = 'bg-blue-100 text-blue-700';
                if (st === 'NEEDS_CORRECTION') badge = 'bg-amber-100 text-amber-700';

                return (
                  <div key={dept} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{dept}</span>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded ${badge}`}>
                          {st.replace('_', ' ')}
                        </span>
                      </div>
                      {entry?.corrections_note && (
                        <p className="text-xs text-amber-700 mt-1">
                          <strong>Supervisor Note:</strong> {entry.corrections_note}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => navigate(`/sitrep/${id}?dept=${dept}`)}
                        className="px-3 py-1.5 border border-slate-300 text-xs font-semibold rounded hover:bg-slate-50"
                      >
                        Inspect Section
                      </button>
                      <button
                        onClick={() => setSelectedDept(dept)}
                        className="px-3 py-1.5 text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold rounded"
                      >
                        Return for Correction
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Return for Correction Modal */}
          {selectedDept && (
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
                <h3 className="text-lg font-bold text-slate-900">
                  Return {selectedDept} Section for Correction
                </h3>
                <textarea
                  rows={4}
                  value={correctionNote}
                  onChange={(e) => setCorrectionNote(e.target.value)}
                  placeholder="Specify what numbers or data need revision by this department encoder..."
                  className="w-full border rounded-lg p-2.5 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setSelectedDept(null)}
                    className="px-4 py-2 border rounded-lg text-sm text-slate-600 hover:bg-slate-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleReturnSection(selectedDept)}
                    disabled={updating}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-semibold"
                  >
                    Confirm Return
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* PDF Preview View */
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm print:hidden">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">SitRep PDF Preview</h2>
              <div className="flex items-center gap-2">
                {pdfError && (
                  <span className="text-xs text-rose-600">Error: {pdfError}</span>
                )}
                <button
                  onClick={handleGeneratePdf}
                  disabled={pdfGenerating}
                  className="px-3 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                >
                  Regenerate PDF
                </button>
                <button
                  onClick={handlePdfClose}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 underline"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
          {pdfBlobUrl && (
            <SitRepPdfPreview
              pdfUrl={pdfBlobUrl}
              className="h-[700px]"
              onError={(err) => setPdfError(err.message)}
            />
          )}
        </div>
      )}
    </div>
  );
}