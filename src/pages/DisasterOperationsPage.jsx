import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { BUTUAN_BARANGAYS } from '../data/ButuanBarangays';
import DisasterOperationDetailsModal from '../components/disasterOperations/DisasterOperationDetailsModal';
import ButuanDisasterMap from '../components/map/ButuanDisasterMap';
import {
  CATEGORY_TYPES,
  DEFAULT_DATA,
  createDisasterOperationsRecord,
  deleteDisasterOperationsRecord,
  getDisasterOperations,
  updateDisasterOperationsRecord,
  validateDisasterOperationsData
} from '../services/disasterOperationsService';
import {
  getReportOperationsRecords,
  reportTypeLabel,
  stageStyle
} from '../services/reportWorkspaceService';

const PAGE_SIZE = 25;

const CATEGORIES = {
  EVACUATION: 'Evacuation / IDP',
  HOUSE_DAMAGE: 'House Damage',
  INCIDENT: 'Incident Records',
  CASUALTY: 'Casualties',
  AGRICULTURE: 'Agriculture & Infrastructure',
  PORT_FLIGHT: 'Ports & Flight Operations',
  SUSPENSION: 'Class Suspension',
  INTERRUPTION: 'Service Interruptions',
  ISSUANCE: 'Issuances'
};

const CATEGORY_FIELDS = {
  EVACUATION: [
    ['location_landmark', 'Location / Landmark'],
    ['name_of_evacuation_center', 'Evacuation Center'],
    ['families', 'Families', 'number'],
    ['individuals', 'Individuals', 'number'],
    ['type_of_evacuation_center', 'Type of Evacuation Center'],
    ['cause_of_idp', 'Cause of Displacement'],
    ['close_date', 'Close Date', 'date'],
    ['quadrant', 'Quadrant'],
    ['year', 'Year', 'number'],
    ['month', 'Month'],
    ['type_of_hazard_in_drrm', 'Hazard Type']
  ],
  HOUSE_DAMAGE: [
    ['type_of_damage_to_house', 'Type of Damage to House'],
    ['cause_of_damage', 'Cause of Damage'],
    ['estimated_damage_cost', 'Estimated Damage Cost', 'number'],
    ['latitude', 'Latitude', 'number'],
    ['longitude', 'Longitude', 'number'],
    ['residential_name', 'Residential Name']
  ],
  INCIDENT: [
    ['type_of_incident', 'Type of Incident'],
    ['remarks_other_details', 'Remarks / Other Details', 'textarea'],
    ['date_ended', 'Date Ended', 'date']
  ],
  CASUALTY: [
    ['type_of_casualty', 'Type of Casualty'],
    ['name', 'Name']
  ],
  AGRICULTURE: [
    ['type_of_damage', 'Type of Damage'],
    ['agriculture_commodity_type', 'Agriculture Commodity Type'],
    ['damage_cost', 'Damage Cost', 'number'],
    ['type_of_infrastructure', 'Type of Infrastructure'],
    ['name_of_establishment', 'Name of Establishment']
  ],
  PORT_FLIGHT: [
    ['type_of_ports', 'Type of Port'],
    ['name_of_establishment', 'Name of Establishment'],
    ['flight', 'Flight']
  ],
  SUSPENSION: [
    ['classification_of_suspension', 'Classification of Suspension'],
    ['date_of_suspension', 'Date of Suspension', 'date'],
    ['date_of_resumption', 'Date of Resumption', 'date'],
    ['reference', 'Reference']
  ],
  INTERRUPTION: [
    ['kind_of_interruption', 'Kind of Interruption'],
    ['date_of_interruption', 'Date of Interruption', 'date'],
    ['date_restored', 'Date Restored', 'date'],
    ['provider', 'Provider']
  ],
  ISSUANCE: [
    ['type_of_issuance', 'Type of Issuance'],
    ['reference', 'Reference']
  ]
};

const HAZARDS = ['FLOOD', 'LANDSLIDE', 'TYPHOON', 'EARTHQUAKE', 'FIRE', 'OTHER'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function blankForm(category) {
  return {
    disaster_operations: '',
    date_of_incident: new Date().toISOString().slice(0, 10),
    category,
    data: { ...DEFAULT_DATA[category] }
  };
}

function displayValue(value) {
  if (value == null || value === '') return '—';
  return String(value);
}

export default function DisasterOperationsPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const role = (profile?.role || '').toUpperCase();
  const activeProfile = profile?.status === 'ACTIVE';
  const canEdit = activeProfile && ['ADMIN', 'SUPERVISOR', 'ENCODER'].includes(role);
  const canDelete = activeProfile && role === 'ADMIN';
  const [records, setRecords] = useState([]);
  const [reportRecords, setReportRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState(null);
  const [filters, setFilters] = useState({
    disaster_operations: '',
    category: '',
    date_from: '',
    date_to: '',
    year: '',
    month: '',
    barangay: '',
    search: ''
  });
  const [page, setPage] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [form, setForm] = useState(() => blankForm(CATEGORY_TYPES[0]));
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [selectedOperation, setSelectedOperation] = useState(null);
  const [editorContext, setEditorContext] = useState(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [result, reports] = await Promise.all([
        getDisasterOperations({
          ...filters,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
          excludeReportRecords: true
        }),
        getReportOperationsRecords().catch((error) => {
          // A missing sync function must not block the historical listing.
          console.error('Unable to load report records:', error);
          return [];
        })
      ]);
      setRecords(result.data);
      setTotal(result.total);
      setReportRecords(reports);
    } catch (error) {
      setLoadError(error.message || 'Unable to load disaster operation records.');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    const timer = window.setTimeout(loadRecords, filters.search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [loadRecords, filters.search]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const selectedFields = useMemo(
    () => CATEGORY_FIELDS[form.category] || [],
    [form.category]
  );

  const setFilter = (key, value) => {
    setPage(0);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const resetFilters = () => {
    setPage(0);
    setFilters({
      disaster_operations: '',
      category: '',
      date_from: '',
      date_to: '',
      year: '',
      month: '',
      barangay: '',
      search: ''
    });
  };

  const openNewRecord = () => {
    setEditorContext(null);
    setEditingRecord(null);
    setForm(blankForm(CATEGORY_TYPES[0]));
    setFormError('');
    setEditorOpen(true);
  };

  const openEditRecord = (record, refreshDetails = null, readOnly = false) => {
    setEditingRecord(record);
    setEditorContext(refreshDetails ? {
      eventId: selectedOperation?.disaster_event_id || null,
      refreshDetails,
      readOnly
    } : null);
    setForm({
      disaster_operations: record.disaster_operations || '',
      date_of_incident: record.date_of_incident || '',
      category: record.category,
      data: { ...DEFAULT_DATA[record.category], ...record.data }
    });
    setFormError('');
    setEditorOpen(true);
  };

  const openRelatedNewRecord = (category, refreshDetails) => {
    if (!selectedOperation?.disaster_event_id) {
      setNotice({ type: 'error', text: 'This record is not linked to a Disaster Operation event, so related records cannot be added.' });
      return;
    }
    const operation = selectedOperation;
    setEditingRecord(null);
    setEditorContext({
      eventId: operation.disaster_event_id,
      refreshDetails,
      readOnly: false
    });
    setForm({
      disaster_operations: operation.disaster_operations || '',
      date_of_incident: operation.date_of_incident || '',
      category,
      data: { ...DEFAULT_DATA[category] }
    });
    setFormError('');
    setEditorOpen(true);
  };

  const updateFormField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const updateDataField = (key, value) => {
    setForm((current) => ({
      ...current,
      data: { ...current.data, [key]: value }
    }));
  };

  const handleCategoryChange = (category) => {
    setForm((current) => ({
      ...current,
      category,
      data: { ...DEFAULT_DATA[category], barangay: current.data.barangay || '' }
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (savingRef.current) return;
    const validation = validateDisasterOperationsData(form.data, form.category);
    if (!form.disaster_operations.trim()) {
      setFormError('Disaster Operations is required.');
      return;
    }
    if (!form.date_of_incident && !editorContext) {
      setFormError('Date of incident is required.');
      return;
    }
    if (!validation.isValid) {
      setFormError(validation.errors.join('. '));
      return;
    }

    const normalizedData = { ...form.data };
    for (const [key, , type] of CATEGORY_FIELDS[form.category]) {
      if (type === 'number' && normalizedData[key] !== '') {
        normalizedData[key] = Number(normalizedData[key]);
      }
    }

    setSaving(true);
    savingRef.current = true;
    setFormError('');
    try {
      const record = { ...form, data: normalizedData };
      if (editingRecord) {
        await updateDisasterOperationsRecord(editingRecord.id, record, user?.id);
        setNotice({ type: 'success', text: 'Record updated successfully.' });
      } else {
        await createDisasterOperationsRecord(record, user?.id, editorContext?.eventId || null);
        setNotice({ type: 'success', text: 'Record created successfully.' });
      }
      setEditorOpen(false);
      const savedContext = editorContext;
      setEditorContext(null);
      if (savedContext) {
        savedContext.refreshDetails();
      }
      await loadRecords();
    } catch (error) {
      setFormError(error.message || 'Unable to save this record.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async (record, refreshDetails = null) => {
    if (!window.confirm('Delete this related record only? The main Disaster Operation and its other records will not be deleted. This cannot be undone.')) return;
    try {
      await deleteDisasterOperationsRecord(record.id);
      setNotice({ type: 'success', text: 'Record deleted successfully.' });
      if (refreshDetails) {
        refreshDetails();
      }
      if (records.length === 1 && page > 0) setPage((current) => current - 1);
      else await loadRecords();
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'Unable to delete this record.' });
    }
  };

  const renderField = ([key, label, type = 'text'], readOnly = false) => {
    const rawValue = form.data[key] ?? '';
    const inputType = type === 'date' && rawValue && !/^\d{4}-\d{2}-\d{2}$/.test(String(rawValue))
      ? 'text'
      : type;
    const commonProps = {
      id: `data-${key}`,
      disabled: readOnly,
      value: rawValue,
      onChange: (event) => updateDataField(key, event.target.value),
      className: 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
    };

    return (
      <label key={key} htmlFor={`data-${key}`} className={type === 'textarea' ? 'sm:col-span-2' : ''}>
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        {key === 'type_of_hazard_in_drrm' ? (
          <select {...commonProps}>
            <option value="">Select hazard</option>
            {HAZARDS.map((hazard) => <option key={hazard} value={hazard}>{hazard}</option>)}
          </select>
        ) : key === 'month' ? (
          <select {...commonProps}>
            <option value="">Select month</option>
            {MONTHS.map((month) => <option key={month} value={month}>{month}</option>)}
          </select>
        ) : type === 'textarea' ? (
          <textarea {...commonProps} rows="3" />
        ) : (
          <input {...commonProps} type={inputType} step={type === 'number' ? 'any' : undefined} />
        )}
      </label>
    );
  };

  return (
    <div className="min-h-screen p-4 font-sans text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">RECORDS MANAGEMENT</span>
              <span className="text-xs font-medium text-slate-500">Historical disaster operations</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Disaster Operations</h1>
            <p className="mt-1 text-xs text-slate-500">
              {canEdit ? 'Create, review, and manage operation records.' : 'Read-only access to operation records.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link to={role === 'ADMIN' ? '/admin' : role === 'VIEWER' ? '/viewer' : role === 'SUPERVISOR' ? '/supervisor' : '/encoder'}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              Back to dashboard
            </Link>
            {canEdit && (
              <button type="button" onClick={openNewRecord}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                + Add record
              </button>
            )}
          </div>
        </header>

        {notice && (
          <div role="status" className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}>
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button>
          </div>
        )}

        {/* Interactive Incident Map */}
        <section className="floating-card overflow-hidden border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Incident Map</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Visualizing incident cases from active reports across Butuan City barangays.
              </p>
            </div>
            <span className="text-xs text-slate-500">Barangay-level view</span>
          </div>
          <ButuanDisasterMap cases={reportRecords} />
        </section>

        {/* Incident reports: one record per SitRep / Terminal Report workspace */}
        <section className="floating-card overflow-hidden border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Incident reports</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                SitReps and terminal reports raised from the field workspaces.
              </p>
            </div>
            <span className="text-xs text-slate-500">
              {reportRecords.length} {reportRecords.length === 1 ? 'report' : 'reports'}
            </span>
          </div>

          {reportRecords.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">No incident reports yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Create a new entry from the operations desk to start a SitRep or terminal report.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Incident</th>
                    <th className="px-4 py-3 font-bold">Type</th>
                    <th className="px-4 py-3 font-bold">Severity</th>
                    <th className="px-4 py-3 font-bold">Stage</th>
                    <th className="px-4 py-3 font-bold">Version</th>
                    <th className="px-4 py-3 font-bold">Affected</th>
                    <th className="px-4 py-3 text-right font-bold">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportRecords.map((record) => {
                    const data = record.data || {};
                    return (
                      <tr key={record.id} className="align-top hover:bg-slate-50/70">
                        <td className="max-w-[260px] px-4 py-3">
                          <div className="font-semibold text-slate-800">{record.disaster_operations}</div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Report #{data.report_number || '—'} · {record.date_of_incident || 'no date'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${
                            data.report_type === 'TERMINAL'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}>
                            {reportTypeLabel(data.report_type)}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-700">{data.severity || '—'}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase ${stageStyle(data.workflow_stage)}`}>
                            {String(data.workflow_stage || 'DRAFT').replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-700">v{data.current_version || 1}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {data.affected_families ?? 0} fam / {data.affected_individuals ?? 0} persons
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => navigate(`/sitrep/${record.sitrep_id}`)}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            Open workspace
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="floating-card border border-slate-200 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-800">Search and filter records</h2>
            <button type="button" onClick={resetFilters} className="text-xs font-semibold text-blue-700 hover:text-blue-900">
              Clear filters
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="lg:col-span-2">
              <span className="text-xs font-semibold text-slate-600">Search</span>
              <input value={filters.search} onChange={(event) => setFilter('search', event.target.value)}
                placeholder="Search operation, location, person, or details"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-600">Disaster Operations</span>
              <input value={filters.disaster_operations} onChange={(event) => setFilter('disaster_operations', event.target.value)}
                placeholder="Filter by operation"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-600">Category</span>
              <select value={filters.category} onChange={(event) => setFilter('category', event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">All categories</option>
                {CATEGORY_TYPES.map((category) => <option key={category} value={category}>{CATEGORIES[category]}</option>)}
              </select>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-600">From date</span>
              <input type="date" value={filters.date_from} onChange={(event) => setFilter('date_from', event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-600">To date</span>
              <input type="date" value={filters.date_to} onChange={(event) => setFilter('date_to', event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-600">Year</span>
              <select value={filters.year} onChange={(event) => setFilter('year', event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">All years</option>
                {Array.from({ length: new Date().getFullYear() - 1999 }, (_, index) => new Date().getFullYear() - index)
                  .map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-600">Month</span>
              <select value={filters.month} onChange={(event) => setFilter('month', event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">All months</option>
                {MONTHS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
              </select>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-600">Barangay</span>
              <input value={filters.barangay} onChange={(event) => setFilter('barangay', event.target.value)}
                placeholder="Search barangay"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            </label>
          </div>
        </section>

        <section className="floating-card overflow-hidden border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
            <h2 className="text-sm font-bold text-slate-800">Operation records</h2>
            <span className="text-xs text-slate-500">{total.toLocaleString()} total records</span>
          </div>
          {loadError ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-red-700">{loadError}</p>
              <button type="button" onClick={loadRecords} className="mt-3 text-xs font-semibold text-blue-700">Try again</button>
            </div>
          ) : loading ? (
            <div className="p-10 text-center text-sm text-slate-500">Loading disaster operation records…</div>
          ) : records.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-slate-700">No records found</p>
              <p className="mt-1 text-xs text-slate-500">Adjust your filters or add a new operation record.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Date</th>
                    <th className="px-4 py-3 font-bold">Operation</th>
                    <th className="px-4 py-3 font-bold">Category</th>
                    <th className="px-4 py-3 font-bold">Barangay</th>
                    <th className="px-4 py-3 font-bold">Details</th>
                    {(canEdit || canDelete) && <th className="px-4 py-3 text-right font-bold">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((record) => (
                    <tr key={record.id} className="align-top hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{record.date_of_incident || '—'}</td>
                      <td className="max-w-[200px] px-4 py-3 font-semibold text-slate-800">
                        <button
                          type="button"
                          onClick={() => setSelectedOperation(record)}
                          className="text-left hover:text-blue-700 hover:underline"
                          aria-label={`View details for ${record.disaster_operations}`}
                        >
                          {record.disaster_operations}
                        </button>
                        {record.sitrep_id && (
                          <button
                            type="button"
                            onClick={() => navigate(`/sitrep/${record.sitrep_id}`)}
                            className="mt-1 block rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100"
                          >
                            From report workspace →
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700">
                          {CATEGORIES[record.category] || record.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{displayValue(record.data?.barangay)}</td>
                      <td className="max-w-[320px] px-4 py-3 text-slate-600">
                        {CATEGORY_FIELDS[record.category]
                          ?.filter(([key]) => key !== 'barangay' && record.data?.[key] != null && record.data[key] !== '')
                          .slice(0, 3)
                          .map(([key, label]) => `${label}: ${record.data[key]}`)
                          .join(' · ') || '—'}
                      </td>
                      {(canEdit || canDelete) && (
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {canEdit && (
                            <button type="button" onClick={() => openEditRecord(record)}
                              className="font-semibold text-blue-700 hover:text-blue-900">Edit</button>
                          )}
                          {canDelete && (
                            <button type="button" onClick={() => handleDelete(record)}
                              className="ml-3 font-semibold text-red-600 hover:text-red-800">Delete</button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3">
            <span className="text-xs text-slate-500">
              {total === 0 ? '0 records' : `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, total)} of ${total}`}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={page === 0 || loading} onClick={() => setPage((current) => current - 1)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">
                Previous
              </button>
              <span className="text-xs text-slate-500">Page {page + 1} of {totalPages}</span>
              <button type="button" disabled={page + 1 >= totalPages || loading} onClick={() => setPage((current) => current + 1)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">
                Next
              </button>
            </div>
          </div>
        </section>
      </div>

      {selectedOperation && (
        <DisasterOperationDetailsModal
          key={selectedOperation.id}
          operation={selectedOperation}
          categories={CATEGORIES}
          categoryFields={CATEGORY_FIELDS}
          canEdit={canEdit}
          canDelete={canDelete}
          notice={notice}
          onDismissNotice={() => setNotice(null)}
          onAddRecord={openRelatedNewRecord}
          onEditRecord={openEditRecord}
          onDeleteRecord={handleDelete}
          onClose={() => setSelectedOperation(null)}
        />
      )}

      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="editor-title"
            className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <form onSubmit={handleSave}>
              <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4">
                <div>
                  <h2 id="editor-title" className="text-lg font-bold text-slate-900">
                    {editorContext?.readOnly ? 'View operation record' : editingRecord ? 'Edit operation record' : 'Add operation record'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">Enter the incident details and category-specific information.</p>
                </div>
                <button type="button" onClick={() => { setEditorOpen(false); setEditorContext(null); }} aria-label="Close"
                  className="rounded-md px-2 text-xl leading-none text-slate-500 hover:bg-slate-100">×</button>
              </div>
              <div className="space-y-5 p-5">
                {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label>
                    <span className="text-xs font-semibold text-slate-700">Disaster Operations <span className="text-red-600">*</span></span>
                    <input required readOnly={Boolean(editorContext)} disabled={editorContext?.readOnly}
                      value={form.disaster_operations} onChange={(event) => updateFormField('disaster_operations', event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label>
                    <span className="text-xs font-semibold text-slate-700">Date of Incident {!editorContext && <span className="text-red-600">*</span>}</span>
                    <input required={!editorContext} disabled={editorContext?.readOnly} type="date" value={form.date_of_incident}
                      onChange={(event) => updateFormField('date_of_incident', event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="sm:col-span-2">
                    <span className="text-xs font-semibold text-slate-700">Category</span>
                    <select disabled={Boolean(editorContext)} value={form.category} onChange={(event) => handleCategoryChange(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {CATEGORY_TYPES.map((category) => <option key={category} value={category}>{CATEGORIES[category]}</option>)}
                    </select>
                  </label>
                </div>
                <div>
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Record details</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-700">Barangay</span>
                      <select disabled={editorContext?.readOnly} value={form.data.barangay || ''} onChange={(event) => updateDataField('barangay', event.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                        <option value="">Select barangay</option>
                        {BUTUAN_BARANGAYS.map((barangay) => <option key={barangay} value={barangay}>{barangay}</option>)}
                      </select>
                    </label>
                    {selectedFields.map((field) => renderField(field, editorContext?.readOnly))}
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
                <button type="button" onClick={() => { setEditorOpen(false); setEditorContext(null); }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700">Cancel</button>
                {!editorContext?.readOnly && (
                  <button type="submit" disabled={saving}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
                    {saving ? 'Saving…' : 'Save record'}
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
