// src/services/sitrepDashboardService.js
// Read-only data access for the SitRep operations dashboard.
import { supabase } from './supabase/client';

const REPORT_SELECT = `
  id,
  incident_id,
  report_number,
  report_type,
  summary,
  affected_families,
  affected_individuals,
  evacuation_centers_active,
  current_version,
  workflow_stage,
  status,
  corrections_note,
  created_at,
  updated_at,
  final_approved_at,
  encoded_by,
  last_updated_by,
  approved_by,
  incidents (
    id,
    title,
    location,
    severity,
    incident_type,
    is_active,
    created_at
  )
`;

export async function fetchSitRepDashboardData() {
  const [reportsResult, incidentsResult, activityResult, incidentDataResult] = await Promise.all([
    supabase
      .from('situation_reports')
      .select(REPORT_SELECT)
      .order('created_at', { ascending: false }),
    supabase
      .from('incidents')
      .select('id, title, severity, incident_type, is_active, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('sitrep_transaction_history')
      .select(
        'id, sitrep_id, incident_id, action, field_changed, previous_value, new_value, remarks, user_name, user_role, department, created_at',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .limit(12),
    supabase
      .from('incident_data')
      .select('sitrep_id, status')
  ]);

  if (reportsResult.error) throw reportsResult.error;
  if (incidentsResult.error) throw incidentsResult.error;
  if (activityResult.error) throw activityResult.error;

  // Readiness data is additive; a missing table must not take down the dashboard.
  if (incidentDataResult.error) {
    console.warn('Dashboard: incident_data unavailable:', incidentDataResult.error.message);
  }

  return {
    reports: reportsResult.data || [],
    incidents: incidentsResult.data || [],
    activity: activityResult.data || [],
    totalUpdates: activityResult.count || 0,
    incidentData: incidentDataResult.data || []
  };
}
