// src/components/dashboard/SitRepDashboard.jsx
// SitRep operations dashboard rendered on the ADMIN Main Page.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { fetchSitRepDashboardData } from '../../services/sitrepDashboardService';
import {
  INTERVAL_LABELS,
  RANGE_OPTIONS,
  SEVERITY_META,
  STAGE_META,
  TYPE_META,
  buildKpis,
  buildSeverityData,
  buildStatusData,
  buildTrendSeries,
  buildTypeData,
  formatRelativeTime,
  reportNumberOf,
  titleOf
} from '../../utils/sitrepDashboardMetrics';
import ChartCard from './ChartCard';
import DonutChart from './DonutChart';
import HorizontalBarChart from './HorizontalBarChart';
import KpiCard from './KpiCard';
import TrendChart from './TrendChart';

const EMPTY_DATA = {
  reports: [],
  incidents: [],
  activity: [],
  totalUpdates: 0,
  incidentData: []
};

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading dashboard data">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white xl:col-span-2" />
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ))}
      </div>
    </div>
  );
}

function ActivityFeed({ items }) {
  if (!items.length) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-1 text-center">
        <p className="text-sm font-semibold text-slate-700">No activity recorded yet</p>
        <p className="text-xs text-slate-400">Saves, reviews, and version events will appear here.</p>
      </div>
    );
  }

  return (
    <ol className="max-h-[318px] space-y-1 overflow-y-auto pr-1">
      {items.map((item) => {
        const report = item.report;
        const reportTitle = report ? titleOf(report) : 'Report';
        const reportNumber = report ? `#${reportNumberOf(report)}` : '#—';
        const content = (
          <>
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-bold text-slate-900">{item.action}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                  {reportNumber}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-600">{reportTitle}</span>
              <span className="mt-0.5 block text-[10px] text-slate-400">
                {item.user_name || 'System User'}
                {item.user_role ? ` · ${item.user_role}` : ''}
                {' · '}
                {formatRelativeTime(item.created_at)}
              </span>
              {item.remarks && (
                <span className="mt-0.5 block truncate text-[10px] text-slate-400">{item.remarks}</span>
              )}
              {!item.remarks && item.field_changed && (
                <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-400">
                  {item.field_changed}
                  {item.new_value ? ` → ${item.new_value}` : ''}
                </span>
              )}
            </span>
          </>
        );
        const className = 'flex items-start gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50';

        return (
          <li key={item.id}>
            <div className={className}>{content}</div>
          </li>
        );
      })}
    </ol>
  );
}

export default function SitRepDashboard() {
  const { profile } = useAuth();
  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastSynced, setLastSynced] = useState(null);
  const inFlightRef = useRef(false);

  const loadDashboard = useCallback(async ({ background = false } = {}) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const nextData = await fetchSitRepDashboardData();
      setData(nextData);
      setLastSynced(new Date());
    } catch (err) {
      console.error('Failed to load SitRep dashboard:', err);
      setError(err.message || 'Unable to load dashboard data.');
    } finally {
      inFlightRef.current = false;
      if (background) setRefreshing(false);
      else setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => loadDashboard(), 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  // Refresh quietly when the officer returns from a report workspace.
  useEffect(() => {
    let timer;
    const handleFocus = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => loadDashboard({ background: true }), 800);
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.clearTimeout(timer);
    };
  }, [loadDashboard]);

  const { reports, incidents, activity, totalUpdates, incidentData } = data;
  const role = (profile?.role || '').toUpperCase();
  const canOpenWorkspace = ['ADMIN', 'SUPERVISOR', 'ENCODER'].includes(role);
  const canCreateReport = ['ADMIN', 'SUPERVISOR', 'ENCODER'].includes(role);

  const kpis = useMemo(() => buildKpis({ reports, incidents, totalUpdates }), [reports, incidents, totalUpdates]);
  const severityData = useMemo(() => buildSeverityData(reports), [reports]);
  const statusData = useMemo(() => buildStatusData(reports), [reports]);
  const typeData = useMemo(() => buildTypeData(reports), [reports]);

  const currentRange = RANGE_OPTIONS.find((option) => option.key === '30D') || RANGE_OPTIONS[1];
  const trendData = useMemo(
    () => buildTrendSeries(reports, '30D', 'DAY'),
    [reports]
  );
  const trendTotal = useMemo(
    () => trendData.reduce((sum, bucket) => sum + bucket.value, 0),
    [trendData]
  );

  const reportById = useMemo(
    () => new Map(reports.map((report) => [report.id, report])),
    [reports]
  );
  const activityItems = useMemo(
    () => activity.map((entry) => ({ ...entry, report: reportById.get(entry.sitrep_id) })),
    [activity, reportById]
  );

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between">
          <span>
            <strong className="font-bold">Dashboard data could not be refreshed.</strong> {error}
          </span>
          <button
            type="button"
            onClick={() => loadDashboard()}
            className="self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 sm:self-auto"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <>
          {reports.length === 0 && (
            <div className="floating-card flex flex-col items-start justify-between gap-3 border border-dashed border-slate-300 bg-white shadow-sm sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-bold text-slate-900">No SitRep reports yet</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Create the first incident workspace to populate the dashboard with real report data.
                </p>
              </div>
            </div>
          )}

          <section aria-label="Key performance indicators" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            <KpiCard
              label="Total SitRep Reports"
              value={kpis.totalReports}
              hint="SitReps and terminal reports"
              icon="reports"
              accent="blue"
            />
            <KpiCard
              label="Active Disaster Operations"
              value={kpis.activeOperations}
              hint="Live incidents under monitoring"
              icon="activity"
              accent="emerald"
            />
            <KpiCard
              label="Reports Pending Review"
              value={kpis.pendingReview}
              hint="Awaiting supervisor clearance"
              icon="clock"
              accent="purple"
            />
            <KpiCard
              label="Approved Reports"
              value={kpis.approved}
              hint="Cleared and finalised"
              icon="check"
              accent="emerald"
            />
            <KpiCard
              label="Total Report Updates"
              value={kpis.totalUpdates}
              hint="Saved changes and version events"
              icon="refresh"
              accent="amber"
            />
          </section>

          <div className="grid gap-5 xl:grid-cols-3">
            <ChartCard
              className="xl:col-span-2"
              title="Reports over time"
              subtitle={`Reports created per day · ${trendTotal.toLocaleString()} in the selected period`}
            >
              <TrendChart data={trendData} color="#2563eb" valueLabel="reports" />
            </ChartCard>

            <ChartCard
              id="recent-activity"
              title="Recent SitRep activity"
              subtitle="Latest saves, reviews, and version events"
            >
              <ActivityFeed items={activityItems} />
            </ChartCard>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <ChartCard
              title="Disaster severity"
              subtitle="Incident severity across all reports"
            >
              <DonutChart
                data={severityData}
                centerLabel="Reports"
                valueLabel="reports"
              />
            </ChartCard>

            <ChartCard
              title="Report status"
              subtitle="Workflow stage of every report"
            >
              <HorizontalBarChart
                data={statusData}
                valueLabel="reports"
              />
            </ChartCard>

            <ChartCard
              title="Disaster type"
              subtitle="Hazard classification of reported incidents"
            >
              <HorizontalBarChart
                data={typeData}
                valueLabel="reports"
              />
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}