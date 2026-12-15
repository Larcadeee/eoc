// src/utils/sitrepDashboardMetrics.js
// Pure data helpers and display metadata for the SitRep operations dashboard.
// Everything here is derived from real report rows; nothing is hardcoded.

export const SEVERITY_ORDER = ['CRITICAL', 'HIGH', 'MODERATE', 'LOW', 'UNKNOWN'];

export const SEVERITY_META = {
  CRITICAL: { label: 'Critical', color: '#e11d48', badge: 'bg-rose-100 text-rose-800' },
  HIGH: { label: 'High', color: '#f97316', badge: 'bg-orange-100 text-orange-800' },
  MODERATE: { label: 'Moderate', color: '#f59e0b', badge: 'bg-amber-100 text-amber-800' },
  LOW: { label: 'Low', color: '#0ea5e9', badge: 'bg-sky-100 text-sky-800' },
  UNKNOWN: { label: 'Unspecified', color: '#94a3b8', badge: 'bg-slate-100 text-slate-600' }
};

export const STAGE_ORDER = ['DRAFT', 'FOR_REVIEW', 'NEEDS_CORRECTION', 'APPROVED'];

export const STAGE_META = {
  DRAFT: { label: 'Draft', color: '#f59e0b', badge: 'bg-amber-100 text-amber-800' },
  FOR_REVIEW: { label: 'For review', color: '#a855f7', badge: 'bg-purple-100 text-purple-800' },
  NEEDS_CORRECTION: { label: 'Needs correction', color: '#f43f5e', badge: 'bg-rose-100 text-rose-800' },
  APPROVED: { label: 'Approved', color: '#10b981', badge: 'bg-emerald-100 text-emerald-800' }
};

export const TYPE_ORDER = ['FLOOD', 'TYPHOON', 'LANDSLIDE', 'EARTHQUAKE', 'FIRE', 'OTHER'];

export const TYPE_META = {
  FLOOD: { label: 'Flood', color: '#2563eb' },
  TYPHOON: { label: 'Typhoon', color: '#4f46e5' },
  LANDSLIDE: { label: 'Landslide', color: '#d97706' },
  EARTHQUAKE: { label: 'Earthquake', color: '#ea580c' },
  FIRE: { label: 'Fire', color: '#e11d48' },
  OTHER: { label: 'Other', color: '#64748b' }
};

export const RANGE_OPTIONS = [
  { key: '7D', label: '7 days', days: 7, intervals: ['DAY', 'WEEK'], defaultInterval: 'DAY' },
  { key: '30D', label: '30 days', days: 30, intervals: ['DAY', 'WEEK'], defaultInterval: 'DAY' },
  { key: '90D', label: '90 days', days: 90, intervals: ['WEEK', 'MONTH'], defaultInterval: 'WEEK' },
  { key: 'ALL', label: 'All time', days: null, intervals: ['MONTH'], defaultInterval: 'MONTH' }
];

export const INTERVAL_LABELS = {
  DAY: 'Daily',
  WEEK: 'Weekly',
  MONTH: 'Monthly'
};

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(value, days) {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

function addMonths(value, months) {
  const date = new Date(value);
  date.setMonth(date.getMonth() + months);
  return date;
}

function startOfWeek(value) {
  const date = startOfDay(value);
  const weekday = date.getDay(); // 0 = Sunday
  date.setDate(date.getDate() - ((weekday + 6) % 7)); // Monday start
  return date;
}

function startOfMonth(value) {
  const date = startOfDay(value);
  date.setDate(1);
  return date;
}

function alignToInterval(value, intervalKey) {
  if (intervalKey === 'WEEK') return startOfWeek(value);
  if (intervalKey === 'MONTH') return startOfMonth(value);
  return startOfDay(value);
}

function nextInterval(value, intervalKey) {
  if (intervalKey === 'WEEK') return addDays(value, 7);
  if (intervalKey === 'MONTH') return addMonths(value, 1);
  return addDays(value, 1);
}

function earliestValidDate(reports) {
  let earliest = null;
  for (const report of reports) {
    const date = new Date(report?.created_at);
    if (Number.isNaN(date.getTime())) continue;
    if (!earliest || date < earliest) earliest = date;
  }
  return earliest;
}

function rangeStart(rangeKey, reports) {
  const option = RANGE_OPTIONS.find((item) => item.key === rangeKey) || RANGE_OPTIONS[1];
  const today = startOfDay(new Date());
  if (option.days) return addDays(today, -(option.days - 1));
  return earliestValidDate(reports) || addDays(today, -150);
}

function makeBuckets(start, end, intervalKey) {
  const buckets = [];
  let cursor = alignToInterval(start, intervalKey);
  let guard = 0;

  while (cursor < end && guard < 600) {
    const bucketEnd = nextInterval(cursor, intervalKey);
    buckets.push({ start: new Date(cursor), end: bucketEnd });
    cursor = bucketEnd;
    guard += 1;
  }

  if (buckets.length === 0) {
    const bucketStart = alignToInterval(end, intervalKey);
    buckets.push({ start: bucketStart, end: nextInterval(bucketStart, intervalKey) });
  }

  return buckets;
}

function bucketLabel(start, intervalKey) {
  if (intervalKey === 'MONTH') {
    return start.toLocaleDateString([], { month: 'short', year: 'numeric' });
  }
  return start.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function bucketFullLabel(start, end, intervalKey) {
  if (intervalKey === 'MONTH') {
    return start.toLocaleDateString([], { month: 'long', year: 'numeric' });
  }
  if (intervalKey === 'WEEK') {
    const last = addDays(end, -1);
    return `Week of ${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }
  return start.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

export function stageOf(report) {
  const raw = String(report?.workflow_stage || report?.status || 'DRAFT').toUpperCase();
  if (raw === 'SUBMITTED') return 'FOR_REVIEW';
  if (raw === 'PUBLISHED' || raw === 'FINAL') return 'APPROVED';
  if (raw === 'RETURNED' || raw === 'CORRECTION') return 'NEEDS_CORRECTION';
  return STAGE_ORDER.includes(raw) ? raw : 'DRAFT';
}

export function severityOf(report) {
  const raw = String(report?.incidents?.severity || 'UNKNOWN').toUpperCase();
  return SEVERITY_ORDER.includes(raw) ? raw : 'UNKNOWN';
}

export function typeOf(report) {
  const raw = String(report?.incidents?.incident_type || 'OTHER').toUpperCase();
  return TYPE_ORDER.includes(raw) ? raw : 'OTHER';
}

export function titleOf(report) {
  return report?.incidents?.title || report?.summary || `SitRep #${report?.report_number ?? '—'}`;
}

export function locationOf(report) {
  return report?.incidents?.location || 'Location not set';
}

export function reportNumberOf(report) {
  return report?.report_number ?? '—';
}

export function reportTypeLabel(report) {
  return report?.report_type === 'TERMINAL' ? 'Terminal report' : 'SitRep';
}

export function buildKpis({ reports = [], incidents = [], totalUpdates = 0 }) {
  const activeIncidentIds = new Set();

  incidents.forEach((incident) => {
    if (incident?.is_active) activeIncidentIds.add(incident.id);
  });

  // If the incidents query is unavailable, fall back to the incident joined
  // onto each report so the operational count is still real data.
  if (activeIncidentIds.size === 0) {
    reports.forEach((report) => {
      if (report?.incidents?.is_active && report.incidents.id) {
        activeIncidentIds.add(report.incidents.id);
      }
    });
  }

  return {
    totalReports: reports.length,
    activeOperations: activeIncidentIds.size,
    pendingReview: reports.filter((report) => stageOf(report) === 'FOR_REVIEW').length,
    approved: reports.filter((report) => stageOf(report) === 'APPROVED').length,
    totalUpdates: Number(totalUpdates) || 0
  };
}

export function buildSeverityData(reports = []) {
  const counts = Object.fromEntries(SEVERITY_ORDER.map((key) => [key, 0]));
  reports.forEach((report) => {
    counts[severityOf(report)] += 1;
  });
  return SEVERITY_ORDER.map((key) => ({ key, ...SEVERITY_META[key], value: counts[key] }));
}

export function buildStatusData(reports = []) {
  const counts = Object.fromEntries(STAGE_ORDER.map((key) => [key, 0]));
  reports.forEach((report) => {
    counts[stageOf(report)] += 1;
  });
  return STAGE_ORDER.map((key) => ({ key, ...STAGE_META[key], value: counts[key] }));
}

export function buildTypeData(reports = []) {
  const counts = Object.fromEntries(TYPE_ORDER.map((key) => [key, 0]));
  reports.forEach((report) => {
    counts[typeOf(report)] += 1;
  });
  return TYPE_ORDER.map((key) => ({ key, ...TYPE_META[key], value: counts[key] }));
}

export function buildTrendSeries(reports = [], rangeKey = '30D', intervalKey = 'DAY') {
  const today = startOfDay(new Date());
  const end = addDays(today, 1);
  const start = rangeStart(rangeKey, reports);
  const buckets = makeBuckets(start, end, intervalKey);

  const datedReports = reports
    .map((report) => ({ report, at: new Date(report?.created_at) }))
    .filter((item) => !Number.isNaN(item.at.getTime()));

  return buckets.map((bucket) => {
    const value = datedReports.reduce(
      (count, item) => (item.at >= bucket.start && item.at < bucket.end ? count + 1 : count),
      0
    );
    return {
      start: bucket.start,
      end: bucket.end,
      label: bucketLabel(bucket.start, intervalKey),
      fullLabel: bucketFullLabel(bucket.start, bucket.end, intervalKey),
      value
    };
  });
}

const ACTION_LABELS = {
  REPORT_CREATED: 'Report created',
  SAVED_DRAFT: 'Inputs saved',
  VERSION_CREATED: 'Version created',
  ADDED_INCIDENT_CASE: 'Case added',
  UPDATED_CASE_ENTRY: 'Case updated',
  REMOVED_INCIDENT_CASE: 'Case removed',
  RETURNED_FOR_CORRECTION: 'Returned for correction',
  DEPARTMENT_UPDATED: 'Department data updated'
};

export function actionLabel(action) {
  const key = String(action || '').toUpperCase();
  if (ACTION_LABELS[key]) return ACTION_LABELS[key];
  const words = key.replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatRelativeTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  const diff = Date.now() - date.getTime();
  const abs = Math.abs(diff);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (abs < minute) return 'Just now';
  if (abs < hour) return `${Math.floor(abs / minute)}m ago`;
  if (abs < day) return `${Math.floor(abs / hour)}h ago`;
  if (abs < 7 * day) return `${Math.floor(abs / day)}d ago`;

  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}
