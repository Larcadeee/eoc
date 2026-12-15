import { supabase } from './supabase/client';

export const CATEGORY_TYPES = [
  'EVACUATION',
  'HOUSE_DAMAGE',
  'INCIDENT',
  'CASUALTY',
  'AGRICULTURE',
  'PORT_FLIGHT',
  'SUSPENSION',
  'INTERRUPTION',
  'ISSUANCE'
];

export const DEFAULT_DATA = {
  EVACUATION: {
    barangay: '', location_landmark: '', name_of_evacuation_center: '',
    families: '', individuals: '', type_of_evacuation_center: '', cause_of_idp: '',
    close_date: '', quadrant: '', year: '', month: '', type_of_hazard_in_drrm: ''
  },
  HOUSE_DAMAGE: {
    barangay: '', type_of_damage_to_house: '', cause_of_damage: '',
    estimated_damage_cost: '', latitude: '', longitude: '', residential_name: ''
  },
  INCIDENT: { barangay: '', type_of_incident: '', remarks_other_details: '', date_ended: '' },
  CASUALTY: { barangay: '', type_of_casualty: '', name: '' },
  AGRICULTURE: {
    barangay: '', type_of_damage: '', agriculture_commodity_type: '', damage_cost: '',
    type_of_infrastructure: '', name_of_establishment: ''
  },
  PORT_FLIGHT: { barangay: '', type_of_ports: '', name_of_establishment: '', flight: '' },
  SUSPENSION: {
    barangay: '', classification_of_suspension: '', date_of_resumption: '', reference: ''
  },
  INTERRUPTION: { barangay: '', kind_of_interruption: '', date_restored: '', provider: '' },
  ISSUANCE: { barangay: '', type_of_issuance: '', reference: '' }
};

const SEARCH_FIELDS = Object.values(DEFAULT_DATA)
  .flatMap((fields) => Object.keys(fields))
  .filter((field, index, fields) => fields.indexOf(field) === index);

function getYearAndMonth(record) {
  const date = record.date_of_incident || '';
  const monthValue = record.data.month;
  const parsedMonth = Number(monthValue) || (
    typeof monthValue === 'string'
      ? new Date(`${monthValue} 1, 2000`).getMonth() + 1
      : null
  );

  return {
    year: Number(date.slice(0, 4)) || Number(record.data.year) || null,
    month: Number(date.slice(5, 7)) || (parsedMonth > 0 ? parsedMonth : null)
  };
}

function throwOnError(error, operation) {
  if (error) {
    console.error(`${operation}:`, error);
    throw error;
  }
}

export async function getDisasterOperations({
  disaster_operations,
  category,
  date_from,
  date_to,
  barangay,
  year,
  month,
  search,
  limit = 25,
  offset = 0,
  excludeReportRecords = false
} = {}) {
  let query = supabase.from('disaster_operations').select('*', { count: 'exact' });

  // Report-owned records are listed in their own section of the page.
  if (excludeReportRecords) query = query.is('sitrep_id', null);

  if (disaster_operations) query = query.eq('disaster_operations', disaster_operations);
  if (category) query = query.eq('category', category);
  if (date_from) query = query.gte('date_of_incident', date_from);
  if (date_to) query = query.lte('date_of_incident', date_to);
  if (year) query = query.gte('date_of_incident', `${year}-01-01`).lte('date_of_incident', `${year}-12-31`);
  if (month && year) {
    const monthNumber = Number(month);
    const start = `${year}-${String(monthNumber).padStart(2, '0')}-01`;
    const end = new Date(Number(year), monthNumber, 0).toISOString().slice(0, 10);
    query = query.gte('date_of_incident', start).lte('date_of_incident', end);
  } else if (month) {
    const monthName = Number.isFinite(Number(month))
      ? new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(2000, Number(month) - 1, 1))
      : month;
    query = query.ilike('data->>month', monthName);
  }
  if (barangay) query = query.ilike('data->>barangay', `%${barangay}%`);
  if (search?.trim()) {
    const term = search.trim().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (term) {
      const pattern = `*${term}*`;
      const searchColumns = [
        'disaster_operations',
        ...SEARCH_FIELDS.map((field) => `data->>${field}`)
      ];
      query = query.or(searchColumns.map((column) => `${column}.ilike.${pattern}`).join(','));
    } else {
      query = query.eq('disaster_operations', '');
    }
  }

  const { data, error, count } = await query
    .order('date_of_incident', { ascending: false })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  throwOnError(error, 'Error fetching disaster operations');

  return { data: data || [], count: count || 0, total: count || 0, limit, offset };
}

export async function getDisasterOperationsById(id) {
  const { data, error } = await supabase
    .from('disaster_operations')
    .select('*')
    .eq('id', id)
    .single();
  throwOnError(error, 'Error fetching disaster operation');
  return data;
}

export async function getDisasterOperationDetails(eventId) {
  if (!eventId) return null;

  const { data: event, error: eventError } = await supabase
    .from('disaster_events')
    .select('*')
    .eq('id', eventId)
    .single();
  throwOnError(eventError, 'Error fetching disaster operation');

  const { data: records, error: recordsError } = await supabase
    .from('disaster_operations')
    .select('*')
    .eq('disaster_event_id', eventId)
    .order('category')
    .order('date_of_incident', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  throwOnError(recordsError, 'Error fetching related disaster operation records');

  return { event, records: records || [] };
}

export async function createDisasterOperationsRecord(record, userId, eventId = null) {
  const payload = {
    disaster_operations: record.disaster_operations,
    date_of_incident: record.date_of_incident || null,
    category: record.category,
    data: { ...DEFAULT_DATA[record.category], ...record.data },
    created_by: userId,
    updated_by: userId
  };

  if (eventId) {
    payload.disaster_event_id = eventId;
    const { year, month } = getYearAndMonth(record);
    payload.year = year;
    payload.month = month;
    payload.hazard_type = record.hazard_type || record.data.type_of_hazard_in_drrm || null;
  }

  const { data, error } = await supabase
    .from('disaster_operations')
    .insert(payload)
    .select()
    .single();
  throwOnError(error, 'Error creating disaster operation record');
  return data;
}

export async function updateDisasterOperationsRecord(id, updates, userId) {
  const { year, month } = getYearAndMonth(updates);
  const { data, error } = await supabase
    .from('disaster_operations')
    .update({
      disaster_operations: updates.disaster_operations,
      date_of_incident: updates.date_of_incident || null,
      category: updates.category,
      data: { ...DEFAULT_DATA[updates.category], ...updates.data },
      year,
      month,
      hazard_type: updates.data.type_of_hazard_in_drrm || null,
      updated_by: userId
    })
    .eq('id', id)
    .select()
    .single();
  throwOnError(error, 'Error updating disaster operation record');
  return data;
}

export async function deleteDisasterOperationsRecord(id) {
  const { error } = await supabase.from('disaster_operations').delete().eq('id', id);
  throwOnError(error, 'Error deleting disaster operation record');
}

export async function searchDisasterOperations(query, { limit = 50 } = {}) {
  const results = await getDisasterOperations({ search: query, limit });
  return results.data;
}

export async function getDisasterOperationsByCategory({ date_from, date_to } = {}) {
  let query = supabase.from('disaster_operations').select('category');
  if (date_from) query = query.gte('date_of_incident', date_from);
  if (date_to) query = query.lte('date_of_incident', date_to);

  const { data, error } = await query;
  throwOnError(error, 'Error fetching disaster operations by category');

  return (data || []).reduce((groups, record) => {
    groups[record.category] = groups[record.category] || { count: 0, records: [] };
    groups[record.category].count += 1;
    groups[record.category].records.push(record);
    return groups;
  }, {});
}

export async function getFilterOptions({ category } = {}) {
  let query = supabase.from('disaster_operations').select('disaster_operations, category');
  if (category) query = query.eq('category', category);
  const { data, error } = await query;
  throwOnError(error, 'Error fetching disaster operation filter options');

  return {
    disaster_operations: [...new Set((data || []).map((record) => record.disaster_operations).filter(Boolean))],
    categories: [...new Set((data || []).map((record) => record.category).filter(Boolean))]
  };
}

export function validateDisasterOperationsData(data, category) {
  const requiredFields = {
    EVACUATION: ['location_landmark', 'name_of_evacuation_center'],
    HOUSE_DAMAGE: ['type_of_damage_to_house'],
    INCIDENT: ['type_of_incident'],
    CASUALTY: ['type_of_casualty', 'name'],
    AGRICULTURE: ['type_of_damage'],
    PORT_FLIGHT: ['type_of_ports'],
    SUSPENSION: ['classification_of_suspension'],
    INTERRUPTION: ['kind_of_interruption'],
    ISSUANCE: ['type_of_issuance']
  };
  const errors = (requiredFields[category] || [])
    .filter((field) => !String(data[field] ?? '').trim())
    .map((field) => `Missing required field: ${field}`);

  const numericFields = {
    EVACUATION: ['families', 'individuals'],
    HOUSE_DAMAGE: ['estimated_damage_cost'],
    AGRICULTURE: ['damage_cost']
  };
  for (const field of numericFields[category] || []) {
    if (data[field] !== '' && data[field] != null && !Number.isFinite(Number(data[field]))) {
      errors.push(`Invalid number format for: ${field}`);
    }
  }

  return { isValid: errors.length === 0, errors };
}
