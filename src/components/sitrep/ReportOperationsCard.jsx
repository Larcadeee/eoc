// src/components/sitrep/ReportOperationsCard.jsx
// Shows the Disaster Operations record this report maintains, and refreshes it.
import React, { useCallback, useEffect, useState } from 'react';
import { getReportOperationsRecord, syncDisasterOperations } from '../../services/reportWorkspaceService';

function display(value) {
  if (value == null || value === '') return '—';
  return String(value);
}

export default function ReportOperationsCard({ sitrepId, onOpenOperations }) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRecord(await getReportOperationsRecord(sitrepId));
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  }, [sitrepId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSync = async () => {
    setSyncing(true);
    setMessage('');
    try {
      const result = await syncDisasterOperations(sitrepId);
      setMessage(result.ok ? 'Disaster Operations record refreshed.' : `Sync failed: ${result.message}`);
      await load();
    } finally {
      setSyncing(false);
    }
  };

  const data = record?.data || {};

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Disaster Operations record</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            This report maintains one record in the Disaster Operations module.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {syncing ? 'Syncing…' : 'Refresh record'}
          </button>
          <button
            type="button"
            onClick={onOpenOperations}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
          >
            Open Disaster Operations
          </button>
        </div>
      </div>

      {message && (
        <p role="status" className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-[11px] font-medium text-slate-700">
          {message}
        </p>
      )}

      {loading ? (
        <p className="mt-3 text-xs text-slate-400">Checking the Disaster Operations record…</p>
      ) : !record ? (
        <p className="mt-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-500">
          Not published yet. Saving the inputs creates its Disaster Operations record.
        </p>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="col-span-2 rounded-lg border border-slate-200 p-3">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Incident</dt>
            <dd className="mt-0.5 truncate text-xs font-semibold text-slate-900">{display(record.disaster_operations)}</dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Type</dt>
            <dd className="mt-0.5 text-xs font-semibold text-slate-800">{display(data.type_of_incident)}</dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Severity</dt>
            <dd className="mt-0.5 text-xs font-semibold text-slate-800">{display(data.severity)}</dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Stage</dt>
            <dd className="mt-0.5 text-xs font-semibold text-slate-800">{display(data.workflow_stage)}</dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Version</dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-slate-800">v{display(data.current_version)}</dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Incident cases</dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-slate-800">{display(data.incident_cases)}</dd>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Affected families / persons</dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-slate-800">
              {display(data.affected_families)} / {display(data.affected_individuals)}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
