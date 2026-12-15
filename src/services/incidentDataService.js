// src/services/incidentDataService.js
// CRUD service for unified incident data structure
import { supabase } from './supabase/client';

export const DEFAULT_AGE = {
  infants_m: 0, infants_f: 0,
  toddlers_m: 0, toddlers_f: 0,
  preschoolers_m: 0, preschoolers_f: 0,
  children_m: 0, children_f: 0,
  teenagers_m: 0, teenagers_f: 0,
  adults_m: 0, adults_f: 0,
  seniors_m: 0, seniors_f: 0
};

export const DEFAULT_SECTOR = {
  pregnant: 0, unaccompanied_m: 0, unaccompanied_f: 0,
  pwds_m: 0, pwds_f: 0,
  solo_m: 0, solo_f: 0,
  indigenous_m: 0, indigenous_f: 0
};

export const SIGNAL_LEVELS = ['None', 'Signal No. 1', 'Signal No. 2', 'Signal No. 3', 'Signal No. 4'];

export const INCIDENT_DATA_FIELDS = {
  // Barangay
  affected_population: [],
  damaged_houses: [],
  // CSWD
  inside_ecs: [],
  outside_ecs: [],
  age_distribution: DEFAULT_AGE,
  sector_breakdown: DEFAULT_SECTOR,
  // CGSD
  roads: [],
  power: [],
  // CAVD
  flooded_areas: [],
  // BCWD
  water_interruptions: [],
  // PAGASA
  bulletin_number: '',
  signal_level: 'None',
  rainfall_24h: '',
  forecast: ''
};

function throwOnError(error, operation) {
  if (error) {
    // Check for common errors
    if (error.code === '42P01' || error.message?.includes('relation "incident_data" does not exist')) {
      console.error(`${operation}: The incident_data table does not exist in the database. Please run the migration: supabase/migrations/20241215_incident_data_consolidation.sql`);
      throw new Error('Database table "incident_data" not found. Please apply the required Supabase migration.');
    }
    if (error.code === '42703' || error.message?.includes('column') && error.message?.includes('does not exist')) {
      console.error(`${operation}: Database column missing:`, error.message);
      throw new Error(`Database schema mismatch: ${error.message}. Please apply required migrations.`);
    }
    console.error(`${operation}:`, error);
    throw error;
  }
}

export async function getIncidentData(sitrepId) {
  const { data, error } = await supabase
    .from('incident_data')
    .select('*')
    .eq('sitrep_id', sitrepId)
    .maybeSingle();
  throwOnError(error, 'Error fetching incident data');
  return data || null;
}

export async function getIncidentDataByIncidentId(incidentId) {
  const { data, error } = await supabase
    .from('incident_data')
    .select('*')
    .eq('incident_id', incidentId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  throwOnError(error, 'Error fetching incident data by incident ID');
  return data || null;
}

export async function createIncidentData(sitrepId, incidentId, userId, initialData = {}) {
  const payload = {
    sitrep_id: sitrepId,
    incident_id: incidentId,
    created_by: userId,
    updated_by: userId,
    ...INCIDENT_DATA_FIELDS,
    ...initialData,
    status: 'IN_PROGRESS'
  };

  const { data, error } = await supabase
    .from('incident_data')
    .insert(payload)
    .select()
    .single();
  throwOnError(error, 'Error creating incident data');
  return data;
}

export async function upsertIncidentData(sitrepId, incidentId, userId, updates) {
  const { data, error } = await supabase
    .from('incident_data')
    .upsert({
      sitrep_id: sitrepId,
      incident_id: incidentId,
      updated_by: userId,
      ...updates,
      status: updates.status || 'IN_PROGRESS'
    }, { onConflict: 'sitrep_id' })
    .select()
    .single();
  throwOnError(error, 'Error upserting incident data');
  return data;
}

export async function updateIncidentData(sitrepId, updates, userId) {
  const { data, error } = await supabase
    .from('incident_data')
    .update({
      ...updates,
      updated_by: userId
    })
    .eq('sitrep_id', sitrepId)
    .select()
    .single();
  throwOnError(error, 'Error updating incident data');
  return data;
}

export async function updateIncidentDataField(sitrepId, field, value, userId) {
  const { data, error } = await supabase
    .from('incident_data')
    .update({
      [field]: value,
      updated_by: userId
    })
    .eq('sitrep_id', sitrepId)
    .select()
    .single();
  throwOnError(error, `Error updating incident data field ${field}`);
  return data;
}

export async function updateIncidentDataArrayField(sitrepId, field, arrayValue, userId) {
  const { data, error } = await supabase
    .from('incident_data')
    .update({
      [field]: arrayValue,
      updated_by: userId
    })
    .eq('sitrep_id', sitrepId)
    .select()
    .single();
  throwOnError(error, `Error updating incident data array field ${field}`);
  return data;
}

export async function updateIncidentDataObjectField(sitrepId, field, objectValue, userId) {
  const { data, error } = await supabase
    .from('incident_data')
    .update({
      [field]: objectValue,
      updated_by: userId
    })
    .eq('sitrep_id', sitrepId)
    .select()
    .single();
  throwOnError(error, `Error updating incident data object field ${field}`);
  return data;
}

export async function setIncidentDataStatus(sitrepId, status, userId) {
  const { data, error } = await supabase
    .from('incident_data')
    .update({
      status,
      updated_by: userId
    })
    .eq('sitrep_id', sitrepId)
    .select()
    .single();
  throwOnError(error, 'Error setting incident data status');
  return data;
}

export async function deleteIncidentData(sitrepId) {
  const { error } = await supabase
    .from('incident_data')
    .delete()
    .eq('sitrep_id', sitrepId);
  throwOnError(error, 'Error deleting incident data');
}

export function validateIncidentData(data) {
  const errors = [];
  
  // Validate arrays have proper structure
  if (data.affected_population && !Array.isArray(data.affected_population)) {
    errors.push('affected_population must be an array');
  }
  if (data.damaged_houses && !Array.isArray(data.damaged_houses)) {
    errors.push('damaged_houses must be an array');
  }
  if (data.inside_ecs && !Array.isArray(data.inside_ecs)) {
    errors.push('inside_ecs must be an array');
  }
  if (data.outside_ecs && !Array.isArray(data.outside_ecs)) {
    errors.push('outside_ecs must be an array');
  }
  if (data.roads && !Array.isArray(data.roads)) {
    errors.push('roads must be an array');
  }
  if (data.power && !Array.isArray(data.power)) {
    errors.push('power must be an array');
  }
  if (data.flooded_areas && !Array.isArray(data.flooded_areas)) {
    errors.push('flooded_areas must be an array');
  }
  if (data.water_interruptions && !Array.isArray(data.water_interruptions)) {
    errors.push('water_interruptions must be an array');
  }
  
  // Validate signal level
  if (data.signal_level && !SIGNAL_LEVELS.includes(data.signal_level)) {
    errors.push(`signal_level must be one of: ${SIGNAL_LEVELS.join(', ')}`);
  }
  
  // Validate status
  if (data.status && !['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'].includes(data.status)) {
    errors.push('status must be NOT_STARTED, IN_PROGRESS, or COMPLETED');
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
}