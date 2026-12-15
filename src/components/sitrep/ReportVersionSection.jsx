// src/components/sitrep/ReportVersionSection.jsx
// Consolidated version history + transaction audit trail for one report.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../services/supabase/client';
import { base64ToPdfObjectUrl, downloadBase64Pdf } from '../../utils/pdfUtils';

const ACTION_LABELS = {
  REPORT_CREATED: 'Report created',
  SAVED_DRAFT: 'Inputs saved',
  VERSION_CREATED: 'Version created',
  ADDED_INCIDENT_CASE: 'Case added',
  UPDATED_CASE_ENTRY: 'Case updated',
  REMOVED_INCIDENT_CASE: 'Case removed',
  RETURNED_FOR_CORRECTION: 'Returned for correction',
  DEPARTMENT_UPDATED: 'Department updated'
};

function actionLabel(action) {
  return ACTION_LABELS[action] || String(action || 'Update').replaceAll('_', ' ').toLowerCase();
}

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

const FILTERS = [
  { key: 'ALL', label: 'Everything' },
  { key: 'VERSIONS', label: 'Revisions' },
  { key: 'ACTIVITY', label: 'Activity' }
];

export default function ReportVersionSection({ sitrepId, onLoadPdfVersion }) {
  const [versions, setVersions] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [versionResult, logResult] = await Promise.all([
        supabase
          .from('sitrep_versions')
          .select('id, version_number, version_label, stage, created_at, created_by_name, snapshot_data, pdf_data')
          .eq('sitrep_id', sitrepId)
          .order('version_number', { ascending: false }),
        supabase
          .from('sitrep_transaction_history')
          .select('*')
          .eq('sitrep_id', sitrepId)
          .order('created_at', { ascending: false })
          .limit(200)
      ]);
      if (versionResult.error) throw versionResult.error;
      if (logResult.error) throw logResult.error;
      setVersions(versionResult.data || []);
      setLogs(logResult.data || []);
    } catch (err) {
      setError(err.message || 'Unable to load the report history.');
    } finally {
      setLoading(false);
    }
  }, [sitrepId]);

  useEffect(() => {
    load();
  }, [load]);

  // One chronological record: revisions and activity interleaved by time.
  const timeline = useMemo(() => {
    const versionItems = versions.map((version) => ({
      key: `version-${version.id}`,
      kind: 'VERSION',
      at: version.created_at,
      title: `Version ${version.version_number}`,
      stage: version.stage,
      who: version.created_by_name || 'System User',
      detail: version.version_label,
      snapshot: version.snapshot_data,
      pdfData: version.pdf_data,
      hasPdf: !!version.pdf_data,
      payload: version
    }));

    const activityItems = logs.map((log) => ({
      key: `log-${log.id}`,
      kind: 'ACTIVITY',
      at: log.created_at,
      title: actionLabel(log.action),
      stage: null,
      who: log.user_name || 'System User',
      role: log.user_role,
      department: log.department,
      field: log.field_changed,
      previousValue: log.previous_value,
      newValue: log.new_value,
      detail: log.remarks,
      payload: log
    }));

    const merged = [...versionItems, ...activityItems].sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()
    );

    if (filter === 'VERSIONS') return merged.filter((item) => item.kind === 'VERSION');
    if (filter === 'ACTIVITY') return merged.filter((item) => item.kind === 'ACTIVITY');
    return merged;
  }, [versions, logs, filter]);

  const latestVersion = versions[0]?.version_number || 0;

  const handleLoadPdf = (pdfBase64, versionNumber) => {
    if (!pdfBase64) return;
    try {
      const url = base64ToPdfObjectUrl(pdfBase64);
      if (onLoadPdfVersion) {
        // Ownership of the object URL transfers to the parent preview tab,
        // which revokes it when the user switches documents or unmounts.
        onLoadPdfVersion(url, versionNumber);
      } else {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Failed to load historical PDF:', err);
    }
  };

  const handleDownloadPdf = (pdfBase64, versionNumber) => {
    if (!pdfBase64) return;
    try {
      downloadBase64Pdf(pdfBase64, `SitRep_v${versionNumber}_${Date.now()}.pdf`);
    } catch (err) {
      console.error('Failed to download historical PDF:', err);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Version and activity history</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Every revision, save, and transaction for this report in one chronological record.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
              {versions.length} {versions.length === 1 ? 'revision' : 'revisions'} · {logs.length} activity
            </span>
            <button
              type="button"
              onClick={load}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {FILTERS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setFilter(option.key)}
              aria-pressed={filter === option.key}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === option.key ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}>
              {option.label}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <p>{error}</p>
          <button type="button" onClick={load} className="mt-2 font-semibold underline">Try again</button>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="p-10 text-center text-xs text-slate-400">Loading the report history…</p>
        ) : timeline.length === 0 ? (
          <p className="p-10 text-center text-xs text-slate-400">No history recorded for this report yet.</p>
        ) : (
          <ol className="divide-y divide-slate-100">
            {timeline.map((item) => {
              const isVersion = item.kind === 'VERSION';
              const isOpen = expandedId === item.key;
              return (
                <li key={item.key} className="p-4 transition-colors hover:bg-slate-50/60 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                          isVersion
                            ? item.stage === 'APPROVED' ? 'bg-emerald-500' : item.stage === 'FOR_REVIEW' ? 'bg-purple-500' : 'bg-blue-500'
                            : 'bg-slate-300'
                        }`} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{item.title}</span>
                          {isVersion && (
                            <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                              v{item.payload.version_number}
                            </span>
                          )}
                          {isVersion && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                              {String(item.stage || 'DRAFT').replace('_', ' ')}
                            </span>
                          )}
                          {isVersion && item.hasPdf && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                              PDF
                            </span>
                          )}
                          {isVersion && !item.hasPdf && (
                            <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                              No PDF
                            </span>
                          )}
                          {!isVersion && (
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                              Activity
                            </span>
                          )}
                          {isVersion && item.payload.version_number === latestVersion && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                              Latest
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {item.who}
                          {item.role ? ` · ${item.role}` : ''}
                          {item.department ? ` · ${item.department}` : ''}
                        </p>
                        {item.detail && (
                          <p className="mt-1 text-xs text-slate-600">{item.detail}</p>
                        )}
                        {item.field && (
                          <p className="mt-1 font-mono text-[11px] text-slate-500">
                            {item.field}
                            {item.previousValue ? <> · <span className="text-rose-600 line-through">{item.previousValue}</span></> : null}
                            {item.newValue ? <> → <span className="font-bold text-emerald-700">{item.newValue}</span></> : null}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <time className="font-mono text-[11px] text-slate-400" dateTime={item.at}>
                        {formatDateTime(item.at)}
                      </time>
                      {isVersion && (
                        <>
                          {item.hasPdf && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleLoadPdf(item.pdfData, item.payload.version_number)}
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                title="Preview this version"
                              >
                                Preview
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadPdf(item.pdfData, item.payload.version_number)}
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                title="Download this version"
                              >
                                Download
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : item.key)}
                            aria-expanded={isOpen}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {isOpen ? 'Hide snapshot' : 'Snapshot'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-[10px] leading-relaxed text-slate-700">
{JSON.stringify(item.snapshot, null, 2)}
                    </pre>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}