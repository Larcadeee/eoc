// src/services/reportWorkspaceService.js
// Shared read/write helpers for a report workspace (SitRep or Terminal Report)
// and its mirrored Disaster Operations record.
import { supabase } from './supabase/client';
import { upsertIncidentData } from './incidentDataService';

export const REPORT_TYPES = [
  { value: 'SITREP', label: 'Situational Report (SitRep)' },
  { value: 'TERMINAL', label: 'Terminal Report' }
];

export const SEVERITY_LEVELS = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'];

export const HAZARD_TYPES = ['FLOOD', 'TYPHOON', 'LANDSLIDE', 'EARTHQUAKE', 'FIRE', 'OTHER'];

export function reportTypeLabel(reportType) {
  return reportType === 'TERMINAL' ? 'Terminal Report' : 'SitRep';
}

export function normalizeReportType(value) {
  return value === 'TERMINAL' ? 'TERMINAL' : 'SITREP';
}

export function normalizeSeverity(value) {
  const normalized = String(value || '').toUpperCase();
  return SEVERITY_LEVELS.includes(normalized) ? normalized : 'MODERATE';
}

export const SEVERITY_STYLES = {
  LOW: 'bg-sky-100 text-sky-800 border-sky-200',
  MODERATE: 'bg-amber-100 text-amber-800 border-amber-200',
  HIGH: 'bg-orange-100 text-orange-800 border-orange-200',
  CRITICAL: 'bg-rose-100 text-rose-800 border-rose-200'
};

export const STAGE_STYLES = {
  APPROVED: 'bg-emerald-100 text-emerald-800',
  FOR_REVIEW: 'bg-purple-100 text-purple-800',
  NEEDS_CORRECTION: 'bg-rose-100 text-rose-800',
  DRAFT: 'bg-amber-100 text-amber-800'
};

export function stageStyle(stage) {
  return STAGE_STYLES[String(stage || 'DRAFT').toUpperCase()] || 'bg-amber-100 text-amber-800';
}

// Creates the incident, its situation report, the unified incident data record and the
// first version snapshot, then publishes the record into Disaster Operations.
export async function createIncidentReport({
  title,
  reportType,
  severity,
  hazardType,
  location,
  summary,
  user,
  profile,
  reportNumber
}) {
  const trimmedTitle = String(title || '').trim();
  if (!trimmedTitle) throw new Error('An incident title is required.');

  const { data: incident, error: incidentError } = await supabase
    .from('incidents')
    .insert([
      {
        title: trimmedTitle,
        incident_type: hazardType || 'OTHER',
        severity: normalizeSeverity(severity),
        location: location || null,
        description: summary || null,
        created_by: user?.id,
        is_active: true
      }
    ])
    .select()
    .single();
  if (incidentError) throw incidentError;

  // Use provided report number or auto-generate next available
  let finalReportNumber = reportNumber;
  if (!finalReportNumber) {
    const { data: latestReport, error: numberError } = await supabase
      .from('situation_reports')
      .select('report_number')
      .order('report_number', { ascending: false })
      .limit(1);
    if (numberError) throw numberError;
    finalReportNumber = (latestReport?.[0]?.report_number || 0) + 1;
  }

  const { data: report, error: reportError } = await supabase
    .from('situation_reports')
    .insert([
      {
        incident_id: incident.id,
        report_number: finalReportNumber,
        report_type: normalizeReportType(reportType),
        summary: summary || `Initial ${reportTypeLabel(reportType)} on ${trimmedTitle}.`,
        affected_families: 0,
        affected_individuals: 0,
        evacuation_centers_active: 0,
        current_version: 1,
        workflow_stage: 'DRAFT',
        status: 'DRAFT',
        encoded_by: user?.id,
        last_updated_by: user?.id
      }
    ])
    .select()
    .single();
  if (reportError) throw reportError;

  // Create unified incident data record
  await upsertIncidentData(report.id, incident.id, user?.id, { status: 'NOT_STARTED' });

  const { error: versionError } = await supabase.from('sitrep_versions').insert([
    {
      sitrep_id: report.id,
      version_number: 1,
      version_label: `Version 1 - ${reportTypeLabel(reportType)} workspace created`,
      stage: 'DRAFT',
      snapshot_data: { incident, report: { ...report }, cases: [], entries: {} },
      created_by: user?.id,
      created_by_name: profile?.full_name || profile?.email || 'System User'
    }
  ]);
  if (versionError) throw versionError;

  await supabase.from('sitrep_transaction_history').insert([
    {
      sitrep_id: report.id,
      incident_id: incident.id,
      version_number: 1,
      user_id: user?.id,
      user_name: profile?.full_name || profile?.email || 'System User',
      user_role: profile?.role || 'ENCODER',
      department: profile?.department || 'CDRRMD',
      action: 'REPORT_CREATED',
      remarks: `${reportTypeLabel(reportType)} created for ${trimmedTitle}`
    }
  ]);

  await syncDisasterOperations(report.id);

  return { incident, report };
}

// Refreshes the Disaster Operations record owned by this report.
// A failure here must never lose the report itself, so it is reported, not thrown.
export async function syncDisasterOperations(sitrepId) {
  const { data, error } = await supabase.rpc('sync_disaster_operations', {
    p_sitrep_id: sitrepId
  });
  if (error) {
    console.error('Disaster Operations sync failed:', error);
    return { ok: false, message: error.message };
  }
  return { ok: true, recordId: data };
}

// The Disaster Operations record owned by a report, if it has one yet.
export async function getReportOperationsRecord(sitrepId) {
  try {
    const { data, error } = await supabase
      .from('disaster_operations')
      .select('id, disaster_operations, date_of_incident, category, data, updated_at')
      .eq('sitrep_id', sitrepId)
      .maybeSingle();
    if (error) {
      // Check if sitrep_id column doesn't exist
      if (error.code === '42703' || error.message?.includes('sitrep_id') && error.message?.includes('does not exist')) {
        console.warn('disaster_operations.sitrep_id column does not exist. Please run migration: supabase/migrations/20241215_sitrep_workspace_unification.sql');
        return null;
      }
      throw error;
    }
    return data || null;
  } catch (err) {
    console.error('Error fetching report operations record:', err);
    return null;
  }
}

// All report-owned records, used by the Disaster Operations listing.
export async function getReportOperationsRecords() {
  try {
    const { data, error } = await supabase
      .from('disaster_operations')
      .select('id, sitrep_id, disaster_operations, date_of_incident, category, data, updated_at')
      .not('sitrep_id', 'is', null)
      .order('updated_at', { ascending: false });
    if (error) {
      // Check if sitrep_id column doesn't exist
      if (error.code === '42703' || error.message?.includes('sitrep_id') && error.message?.includes('does not exist')) {
        console.warn('disaster_operations.sitrep_id column does not exist. Please run migration: supabase/migrations/20241215_sitrep_workspace_unification.sql');
        return [];
      }
      throw error;
    }
    return data || [];
  } catch (err) {
    console.error('Error fetching report operations records:', err);
    return [];
  }
}
