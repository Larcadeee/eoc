// src/pages/encoder/NewEntryPage.jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BUTUAN_BARANGAYS } from '../../data/ButuanBarangays';
import {
  HAZARD_TYPES,
  REPORT_TYPES,
  SEVERITY_LEVELS,
  SEVERITY_STYLES,
  createIncidentReport
} from '../../services/reportWorkspaceService';
import { supabase } from '../../services/supabase/client';

const FIELD_CLASS =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

export default function NewEntryPage() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [title, setTitle] = useState('');
  const [reportType, setReportType] = useState('SITREP');
  const [severity, setSeverity] = useState('MODERATE');
  const [hazardType, setHazardType] = useState('FLOOD');
  const [location, setLocation] = useState('');
  const [summary, setSummary] = useState('');
  const [sitrepNumber, setSitrepNumber] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [nextReportNumber, setNextReportNumber] = useState(null);

  const userDept = profile?.department || 'CDRRMD';
  const canCreateDisaster =
    userDept === 'CDRRMD' ||
    profile?.role === 'ADMIN' ||
    profile?.role === 'SUPERVISOR';

  // Fetch the next available report number on mount
  useState(() => {
    const fetchNextNumber = async () => {
      try {
        const { data: latestReport } = await supabase
          .from('situation_reports')
          .select('report_number')
          .order('report_number', { ascending: false })
          .limit(1);
        const next = (latestReport?.[0]?.report_number || 0) + 1;
        setNextReportNumber(next);
        setSitrepNumber(String(next));
      } catch (err) {
        console.warn('Could not fetch next report number:', err);
      }
    };
    fetchNextNumber();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canCreateDisaster) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('An incident title is required.');
      return;
    }

    const reportNum = Number(sitrepNumber);
    if (!sitrepNumber.trim() || Number.isNaN(reportNum) || reportNum < 1) {
      setError('A valid SitRep number is required.');
      return;
    }

    setCreating(true);
    setError('');

    try {
      const { report } = await createIncidentReport({
        title: trimmedTitle,
        reportType,
        severity,
        hazardType,
        location,
        summary,
        user,
        profile,
        reportNumber: reportNum
      });

      navigate(`/sitrep/${report.id}`);
    } catch (err) {
      setError(`Initialization failed: ${err.message}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row justify-between sm:items-center pb-5 border-b border-slate-200 gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-1">
              <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-xs font-bold rounded">
                ENCODER DESK
              </span>
              <span className="px-2 py-0.5 bg-purple-100 text-purple-800 text-xs font-bold rounded uppercase">
                {userDept}
              </span>
              <span className="text-xs text-slate-500 font-medium">CDRRMD EOC Field Intake</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">New Incident Entry</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Create a new Situational Report or Terminal Report workspace
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/encoder')}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Back to desk
            </button>
          </div>
        </header>

        <section className="floating-card border border-slate-200 shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 bg-slate-50/60">
            <h2 className="text-base font-bold text-slate-900">Incident Information</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              This information identifies the report across the Disaster Operations module.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-5">
            {error && (
              <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-semibold text-slate-700">
                  Incident title <span className="text-rose-600">*</span>
                </span>
                <input
                  type="text"
                  required
                  disabled={creating}
                  placeholder="e.g. Typhoon Bising / Agusan River overflow"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={FIELD_CLASS}
                />
                {!title.trim() && (
                  <span className="mt-1 block text-[11px] font-medium text-rose-600">
                    A title is required before the workspace can be created.
                  </span>
                )}
              </label>

              <label className="sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-semibold text-slate-700">
                  SitRep Number <span className="text-rose-600">*</span>
                </span>
                <input
                  type="number"
                  required
                  disabled={creating}
                  min="1"
                  step="1"
                  placeholder="e.g. 1, 2, 3..."
                  value={sitrepNumber}
                  onChange={(event) => setSitrepNumber(event.target.value)}
                  className={FIELD_CLASS}
                />
                {nextReportNumber !== null && (
                  <span className="mt-1 block text-[11px] text-slate-400">
                    Next automatic number: {nextReportNumber}
                  </span>
                )}
                {!sitrepNumber.trim() && (
                  <span className="mt-1 block text-[11px] font-medium text-rose-600">
                    A valid SitRep number is required.
                  </span>
                )}
              </label>

              <label>
                <span className="text-xs font-semibold text-slate-700">Type</span>
                <select
                  disabled={creating}
                  value={reportType}
                  onChange={(event) => setReportType(event.target.value)}
                  className={FIELD_CLASS}
                >
                  {REPORT_TYPES.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] text-slate-400">
                  Saved as the report classification and shown in Disaster Operations.
                </span>
              </label>

              <label>
                <span className="text-xs font-semibold text-slate-700">Severity</span>
                <select
                  disabled={creating}
                  value={severity}
                  onChange={(event) => setSeverity(event.target.value)}
                  className={FIELD_CLASS}
                >
                  {SEVERITY_LEVELS.map((level) => (
                    <option key={level} value={level}>{level}</option>
                  ))}
                </select>
                <span className="mt-1 block">
                  <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${SEVERITY_STYLES[severity] || SEVERITY_STYLES.MODERATE}`}>
                    {severity}
                  </span>
                </span>
              </label>

              <label>
                <span className="text-xs font-semibold text-slate-700">Hazard type</span>
                <select
                  disabled={creating}
                  value={hazardType}
                  onChange={(event) => setHazardType(event.target.value)}
                  className={FIELD_CLASS}
                >
                  {HAZARD_TYPES.map((hazard) => (
                    <option key={hazard} value={hazard}>{hazard}</option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Primary affected barangay</span>
                <select
                  disabled={creating}
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  className={FIELD_CLASS}
                >
                  <option value="">Not specified</option>
                  {BUTUAN_BARANGAYS.map((barangay) => (
                    <option key={barangay} value={barangay}>{barangay}</option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-semibold text-slate-700">Situation overview</span>
                <textarea
                  rows={4}
                  disabled={creating}
                  placeholder="Narrate the current situation relative to this incident. This text appears in the report preview."
                  value={summary}
                  onChange={(event) => setSummary(event.target.value)}
                  className={FIELD_CLASS}
                />
              </label>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-[11px] text-slate-500">
              Classification: <strong className="text-slate-700">
                {reportType === 'TERMINAL' ? 'Terminal Report' : 'Situational Report'}
              </strong>
              {' · '}Severity <strong className="text-slate-700">{severity}</strong>
              {' · '}Hazard <strong className="text-slate-700">{hazardType}</strong>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => navigate('/encoder')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {creating ? 'Creating workspace…' : 'Create incident workspace'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}