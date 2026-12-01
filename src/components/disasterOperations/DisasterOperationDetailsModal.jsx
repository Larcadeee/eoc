import { useEffect, useMemo, useRef, useState } from 'react';
import { getDisasterOperationDetails } from '../../services/disasterOperationsService';

const OVERVIEW_FIELDS = [
  ['date_of_incident', 'Date of Incident'],
  ['year', 'Year'],
  ['month', 'Month'],
  ['hazard_type', 'Hazard Type'],
  ['quadrant', 'Quadrant']
];

function display(value) {
  if (value == null || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function fieldLabel(key, fields) {
  const knownLabel = fields.find(([fieldKey]) => fieldKey === key)?.[1];
  return knownLabel || key.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function DisasterOperationDetailsModal({
  operation,
  categories,
  categoryFields,
  canEdit,
  canDelete,
  notice,
  onDismissNotice,
  onAddRecord,
  onEditRecord,
  onDeleteRecord,
  onClose
}) {
  const [event, setEvent] = useState(null);
  const [records, setRecords] = useState([]);
  const [activeCategory, setActiveCategory] = useState('OVERVIEW');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [deletingRecordId, setDeletingRecordId] = useState(null);
  const deletingRecordIds = useRef(new Set());

  useEffect(() => {
    let active = true;

    async function loadDetails() {
      setLoading(true);
      setError('');
      try {
        const details = operation.disaster_event_id
          ? await getDisasterOperationDetails(operation.disaster_event_id)
          : { event: null, records: [operation] };
        if (!active) return;
        setEvent(details.event);
        setRecords(details.records);
      } catch (loadError) {
        if (active) setError(loadError.message || 'Unable to load operation details.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDetails();
    return () => {
      active = false;
    };
  }, [operation, refreshKey]);

  const counts = useMemo(() => records.reduce((result, record) => {
    result[record.category] = (result[record.category] || 0) + 1;
    return result;
  }, {}), [records]);

  const activeRecords = activeCategory === 'OVERVIEW'
    ? []
    : records.filter((record) => record.category === activeCategory);

  const requestRefresh = () => setRefreshKey((current) => current + 1);
  const selectedEvent = event || operation;
  const firstRecordWith = (field) => records.find((record) => record[field] != null && record[field] !== '');
  const firstRecordWithData = (field) => records.find((record) => record.data?.[field] != null && record.data[field] !== '');
  const overviewValues = {
    date_of_incident: event?.date_of_incident || operation.date_of_incident || firstRecordWith('date_of_incident')?.date_of_incident,
    year: event?.year || operation.year || firstRecordWith('year')?.year || firstRecordWithData('year')?.data?.year,
    month: event?.month || operation.month || firstRecordWith('month')?.month || firstRecordWithData('month')?.data?.month,
    hazard_type: event?.hazard_type || operation.hazard_type || firstRecordWith('hazard_type')?.hazard_type || firstRecordWithData('type_of_hazard_in_drrm')?.data?.type_of_hazard_in_drrm,
    quadrant: event?.quadrant || operation.quadrant || firstRecordWith('quadrant')?.quadrant || firstRecordWithData('quadrant')?.data?.quadrant
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-5"
      role="presentation"
      onMouseDown={(click) => {
        if (click.target === click.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="operation-details-title"
        className="flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
              Disaster Operation Details
            </p>
            <h2 id="operation-details-title" className="mt-1 truncate text-lg font-bold text-slate-900 sm:text-xl">
              {selectedEvent.disaster_operations}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {event?.date_of_incident || operation.date_of_incident || 'Incident date not recorded'}
              {' · '}{records.length} related {records.length === 1 ? 'record' : 'records'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close operation details"
            className="shrink-0 rounded-lg px-3 py-1 text-2xl leading-none text-slate-500 hover:bg-slate-100"
          >
            ×
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label="Operation detail sections"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 p-2 md:w-64 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-3"
          >
            <button
              type="button"
              onClick={() => setActiveCategory('OVERVIEW')}
              aria-current={activeCategory === 'OVERVIEW' ? 'page' : undefined}
              className={`flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs font-semibold ${
                activeCategory === 'OVERVIEW' ? 'bg-blue-100 text-blue-900' : 'text-slate-600 hover:bg-white'
              }`}
            >
              <span>Overview</span>
            </button>
            {Object.entries(categories).map(([category, label]) => (
              <button
                type="button"
                key={category}
                onClick={() => setActiveCategory(category)}
                aria-current={activeCategory === category ? 'page' : undefined}
                className={`flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs font-semibold ${
                  activeCategory === category ? 'bg-blue-100 text-blue-900' : 'text-slate-600 hover:bg-white'
                }`}
              >
                <span>{label}</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] text-slate-600">
                  {counts[category] || 0}
                </span>
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {notice && (
              <div
                role="status"
                className={`mb-4 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs ${
                  notice.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                <span>{notice.text}</span>
                <button type="button" onClick={onDismissNotice} aria-label="Dismiss notification">×</button>
              </div>
            )}
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500" role="status">
                Loading related operation records…
              </div>
            ) : error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={requestRefresh}
                  className="mt-3 font-semibold underline"
                >
                  Try again
                </button>
              </div>
            ) : activeCategory === 'OVERVIEW' ? (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Overview</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Main event details and related category record totals.
                  </p>
                </div>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 p-4 sm:col-span-2 lg:col-span-3">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Disaster Operations</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {display(event?.disaster_operations || operation.disaster_operations)}
                    </dd>
                  </div>
                  {OVERVIEW_FIELDS.map(([key, label]) => (
                    <div key={key} className="rounded-xl border border-slate-200 p-4">
                      <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</dt>
                      <dd className="mt-1 text-sm text-slate-800">
                        {display(overviewValues[key])}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Related records</h4>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                    {Object.entries(categories).map(([category, label]) => (
                      <button
                        type="button"
                        key={category}
                        onClick={() => setActiveCategory(category)}
                        className="rounded-xl border border-slate-200 p-3 text-left hover:border-blue-300 hover:bg-blue-50"
                      >
                        <span className="block text-lg font-bold text-slate-900">{counts[category] || 0}</span>
                        <span className="text-[10px] font-medium text-slate-600">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <section aria-labelledby="operation-category-title">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 id="operation-category-title" className="text-base font-bold text-slate-900">
                      {categories[activeCategory]}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeRecords.length} {activeRecords.length === 1 ? 'record' : 'records'} associated with this operation.
                    </p>
                  </div>
                  {canEdit && operation.disaster_event_id && (
                    <button
                      type="button"
                      onClick={() => onAddRecord(activeCategory, requestRefresh)}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      + Add record
                    </button>
                  )}
                </div>

                {activeRecords.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-700">No associated records</p>
                    <p className="mt-1 text-xs text-slate-500">
                      This operation has no {categories[activeCategory].toLowerCase()} records.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeRecords.map((record) => {
                      const fields = categoryFields[record.category] || [];
                      const recordValues = [
                        ['Barangay', record.barangay_raw || record.barangay || record.data?.barangay],
                        ['Date of Incident', record.date_of_incident],
                        ...Object.entries(record.data || {}).map(([key, value]) => [fieldLabel(key, fields), value])
                      ].filter(([, value]) => value != null && value !== '');

                      return (
                        <article key={record.id} className="rounded-xl border border-slate-200 bg-white p-4">
                          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {record.data?.name_of_evacuation_center
                                  || record.data?.type_of_incident
                                  || record.data?.type_of_damage_to_house
                                  || record.data?.type_of_casualty
                                  || record.data?.type_of_damage
                                  || record.data?.type_of_ports
                                  || record.data?.classification_of_suspension
                                  || record.data?.kind_of_interruption
                                  || record.data?.type_of_issuance
                                  || record.barangay_raw
                                  || categories[record.category]}
                              </p>
                              <p className="mt-1 text-[10px] text-slate-500">
                                {record.date_of_incident || 'No incident date'} · {record.barangay_raw || record.barangay || 'No barangay'}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 text-xs">
                              <button
                                type="button"
                                onClick={() => onEditRecord(record, requestRefresh, true)}
                                className="font-semibold text-blue-700 hover:text-blue-900"
                              >
                                View
                              </button>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => onEditRecord(record, requestRefresh, false)}
                                  className="font-semibold text-slate-700 hover:text-slate-900"
                                >
                                  Edit
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  disabled={deletingRecordId === record.id}
                                  onClick={async () => {
                                    if (deletingRecordIds.current.has(record.id)) return;
                                    deletingRecordIds.current.add(record.id);
                                    setDeletingRecordId(record.id);
                                    try {
                                      await onDeleteRecord(record, requestRefresh);
                                    } finally {
                                      deletingRecordIds.current.delete(record.id);
                                      setDeletingRecordId(null);
                                    }
                                  }}
                                  className="font-semibold text-red-600 hover:text-red-800"
                                >
                                  {deletingRecordId === record.id ? 'Deleting…' : 'Delete'}
                                </button>
                              )}
                            </div>
                          </div>
                          {recordValues.length === 0 ? (
                            <p className="text-xs text-slate-500">No additional details recorded.</p>
                          ) : (
                            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                              {recordValues.map(([label, value], index) => (
                                <div key={`${label}-${index}`} className="min-w-0">
                                  <dt className="text-[10px] font-semibold text-slate-500">{label}</dt>
                                  <dd className="break-words text-xs text-slate-800">{display(value)}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
