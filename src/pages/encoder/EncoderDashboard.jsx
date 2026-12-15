import { useState, useEffect } from 'react';
import { supabase } from '../../services/supabase/client';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { BUTUAN_BARANGAYS } from '../../data/ButuanBarangays';
import {
  HAZARD_TYPES,
  REPORT_TYPES,
  SEVERITY_LEVELS,
  SEVERITY_STYLES,
  createIncidentReport
} from '../../services/reportWorkspaceService';
import { getIncidentData } from '../../services/incidentDataService';
export default function EncoderDashboard() {
  const { user, profile, signOut } = useAuth();

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStage, setFilterStage] = useState('ALL');

  // Department and clearance verification
  const userDept = profile?.department || 'CDRRMD';
  const canCreateDisaster =
    userDept === 'CDRRMD' ||
    profile?.role === 'ADMIN' ||
    profile?.role === 'SUPERVISOR';

  const loadOperationalReports = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('situation_reports')
        .select(`
          *,
          incidents (id, title, location, severity, incident_type, is_active)
        `)
        .order('updated_at', { ascending: false });

      if (error) throw error;

      // Fetch incident data for each report
      const reportsWithData = await Promise.all(
        (data || []).map(async (report) => {
          try {
            const incidentData = await getIncidentData(report.id);
            return {
              ...report,
              incident_data: incidentData
            };
          } catch (dataErr) {
            // Table might not exist yet
            return {
              ...report,
              incident_data: null
            };
          }
        })
      );

      setReports(reportsWithData);
    } catch (err) {
      console.error('Failed to load operational reports:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOperationalReports();
  }, []);

  const filteredReports = reports.filter((r) => {
    if (filterStage === 'ALL') return true;
    return r.workflow_stage === filterStage;
  });

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Navigation & Header */}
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
            <h1 className="text-2xl font-bold text-slate-900">
              {userDept === 'CDRRMD' ? 'Disaster Operations Workspace' : `${userDept} Agency Data Portal`}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Active Officer: {profile?.full_name || profile?.email} ({userDept})
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/disaster-operations"
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold rounded-lg text-slate-700 shadow-sm transition-colors">
              Historical Records
            </Link>
            {/* Strictly only visible for CDRRMD, Supervisor, or Admin */}
            {canCreateDisaster && (
              <Link
                to="/encoder/new-entry"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <span>+</span>
                <span> New Entry</span>
              </Link>
            )}

            <button
              onClick={signOut}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold rounded-lg text-slate-700 shadow-sm transition-colors"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Operational KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="floating-card border border-slate-200 shadow-sm">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Active Calamity Records</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{reports.length}</div>

          </div>
          <div className="floating-card border border-slate-200 shadow-sm">
            <div className="text-[11px] font-semibold uppercase text-amber-600">Working Drafts</div>
            <div className="text-2xl font-bold text-amber-600 mt-1">
              {reports.filter((r) => r.workflow_stage === 'DRAFT').length}
            </div>

          </div>
          <div className="floating-card border border-slate-200 shadow-sm">
            <div className="text-[11px] font-semibold uppercase text-purple-600">Under Review</div>
            <div className="text-2xl font-bold text-purple-600 mt-1">
              {reports.filter((r) => r.workflow_stage === 'FOR_REVIEW').length}
            </div>

          </div>
          <div className="floating-card border border-slate-200 shadow-sm">
            <div className="text-[11px] font-semibold uppercase text-rose-600">Needs Correction</div>
            <div className="text-2xl font-bold text-rose-600 mt-1">
              {reports.filter((r) => r.workflow_stage === 'NEEDS_CORRECTION').length}
            </div>

          </div>
        </div>

        {/* Central Disaster Roster Table */}
        <div className="floating-card border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Active Calamity & SitRep Records</h2>
              <p className="text-xs text-slate-500">Capture once, update continuously, track every change</p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500 uppercase">Stage:</label>
              <select
                value={filterStage}
                onChange={(e) => setFilterStage(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none"
              >
                <option value="ALL">All Records</option>
                <option value="DRAFT">Working Drafts</option>
                <option value="FOR_REVIEW">For Review</option>
                <option value="NEEDS_CORRECTION">Needs Correction</option>
                <option value="APPROVED">Approved</option>
              </select>
              <button
                onClick={loadOperationalReports}
                className="text-xs px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg"
              >
                Refresh
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Disaster & SitRep</th>
                  <th className="px-4 py-3.5">Version & Stage</th>
                  <th className="px-4 py-3.5">Department Readiness</th>
                  <th className="px-4 py-3.5">Last Activity</th>
                  <th className="px-5 py-3.5 text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan="5" className="px-5 py-8 text-center text-slate-400">
                      Loading disaster workspaces...
                    </td>
                  </tr>
                ) : filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="px-5 py-8 text-center text-slate-400">
                      No disaster records found.
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((r) => {
                    const incidentData = r.incident_data;
                    const status = incidentData?.status || 'NOT_STARTED';
                    const isCompleted = status === 'COMPLETED';
                    const isInProgress = status === 'IN_PROGRESS';
                    const completionPct = isCompleted ? 100 : isInProgress ? 50 : 0;

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-4">
                          <div className="font-mono font-bold text-slate-900">
                            SitRep #{r.report_number} • {r.incidents?.incident_type}
                          </div>
                          <div className="font-semibold text-slate-800 text-sm mt-0.5">
                            {r.incidents?.title}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {r.report_type === 'TERMINAL' ? 'Terminal Report' : 'Situational Report'} • Severity{' '}
                            <span className="font-semibold">{r.incidents?.severity}</span> • {r.incidents?.location}
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold px-2 py-0.5 bg-slate-100 text-slate-800 rounded">
                              v{r.current_version || 1}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                r.workflow_stage === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.workflow_stage === 'FOR_REVIEW'
                                  ? 'bg-purple-100 text-purple-800'
                                  : r.workflow_stage === 'NEEDS_CORRECTION'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {(r.workflow_stage || 'DRAFT').replace('_', ' ')}
                            </span>
                          </div>
                          {r.corrections_note && (
                            <p className="text-[11px] text-rose-700 mt-1 line-clamp-1">
                              <strong>Note:</strong> {r.corrections_note}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1">
                            <span>Unified Data: {status.replace('_', ' ')}</span>
                            <span>{completionPct}%</span>
                          </div>
                          <div className="w-36 h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full transition-all"
                              style={{ width: `${completionPct}%` }}
                            />
                          </div>
                          <div className="flex gap-1 mt-1.5 text-[9px] font-mono">
                            <span
                              title={`Incident Data: ${status}`}
                              className={`px-1 rounded ${
                                isCompleted
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : isInProgress
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              DATA
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-4 text-slate-500 whitespace-nowrap">
                          <div>{new Date(r.updated_at).toLocaleDateString()}</div>
                          <div className="text-[10px] text-slate-400">
                            {new Date(r.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </td>

                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <Link
                            to={`/sitrep/${r.id}`}
                            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition-colors"
                          >
                            <span>Open Workspace</span>
                            <span>&rarr;</span>
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}