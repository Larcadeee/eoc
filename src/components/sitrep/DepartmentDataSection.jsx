// src/components/sitrep/DepartmentDataSection.jsx
// Unified incident data input section - all fields consolidated using incident_data table
import React, { useState, useEffect, useCallback } from 'react';
import { BUTUAN_BARANGAYS } from '../../data/ButuanBarangays';
import {
  getIncidentData,
  upsertIncidentData,
  updateIncidentDataArrayField,
  updateIncidentDataObjectField,
  setIncidentDataStatus,
  validateIncidentData,
  DEFAULT_AGE,
  DEFAULT_SECTOR,
  SIGNAL_LEVELS
} from '../../services/incidentDataService';

const WATER_LEVELS = ['ANKLE DEEP', 'KNEE DEEP', 'WAIST DEEP', 'CHEST DEEP', 'NECK DEEP'];
const ROAD_STATUSES = ['NOT PASSABLE', 'PASSABLE TO HEAVY VEHICLES ONLY', 'PASSABLE TO ALL VEHICLES'];
const POWER_STATUSES = ['OUTAGE', 'RESTORED'];
const WATER_STATUSES = ['OUTAGE', 'RESTORED'];

const FIELD_CLASS = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100';

export default function DepartmentDataSection({
  sitrepId,
  incidentId,
  isSupervisor,
  data: initialData = {},
  status: initialStatus = 'NOT_STARTED',
  onDataChange,
  onSaved,
  user
}) {
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [loaded, setLoaded] = useState(false);
  const [sectionStatus, setSectionStatus] = useState(initialStatus);

  // Barangay data
  const [affectedPop, setAffectedPop] = useState([]);
  const [damagedHouses, setDamagedHouses] = useState([]);

  // CSWD data
  const [insideEcs, setInsideEcs] = useState([]);
  const [outsideEcs, setOutsideEcs] = useState([]);
  const [ageDist, setAgeDist] = useState({ ...DEFAULT_AGE });
  const [sectorDist, setSectorDist] = useState({ ...DEFAULT_SECTOR });

  // CGSD data
  const [roads, setRoads] = useState([]);
  const [power, setPower] = useState([]);

  // CAVD data
  const [floodedAreas, setFloodedAreas] = useState([]);

  // BCWD data
  const [waterInterrupts, setWaterInterrupts] = useState([]);

  // PAGASA data
  const [bulletinNum, setBulletinNum] = useState('');
  const [signalLevel, setSignalLevel] = useState('None');
  const [rainfall24h, setRainfall24h] = useState('');
  const [forecast, setForecast] = useState('');

  const canEdit = isSupervisor;

  // Load data from incident_data table
  const loadData = useCallback(async () => {
    try {
      const incidentData = await getIncidentData(sitrepId);
      if (incidentData) {
        setAffectedPop(incidentData.affected_population || []);
        setDamagedHouses(incidentData.damaged_houses || []);
        setInsideEcs(incidentData.inside_ecs || []);
        setOutsideEcs(incidentData.outside_ecs || []);
        setAgeDist({ ...DEFAULT_AGE, ...(incidentData.age_distribution || {}) });
        setSectorDist({ ...DEFAULT_SECTOR, ...(incidentData.sector_breakdown || {}) });
        setRoads(incidentData.roads || []);
        setPower(incidentData.power || []);
        setFloodedAreas(incidentData.flooded_areas || []);
        setWaterInterrupts(incidentData.water_interruptions || []);
        setBulletinNum(incidentData.bulletin_number || '');
        setSignalLevel(incidentData.signal_level || 'None');
        setRainfall24h(incidentData.rainfall_24h || '');
        setForecast(incidentData.forecast || '');
        setSectionStatus(incidentData.status || 'NOT_STARTED');
      } else if (initialData && Object.keys(initialData).length > 0) {
        // Fallback to initial data passed from workspace
        setAffectedPop(initialData.affected_population || []);
        setDamagedHouses(initialData.damaged_houses || []);
        setInsideEcs(initialData.inside_ecs || []);
        setOutsideEcs(initialData.outside_ecs || []);
        setAgeDist({ ...DEFAULT_AGE, ...(initialData.age_distribution || {}) });
        setSectorDist({ ...DEFAULT_SECTOR, ...(initialData.sector_breakdown || {}) });
        setRoads(initialData.roads || []);
        setPower(initialData.power || []);
        setFloodedAreas(initialData.flooded_areas || []);
        setWaterInterrupts(initialData.water_interruptions || []);
        setBulletinNum(initialData.bulletin_number || '');
        setSignalLevel(initialData.signal_level || 'None');
        setRainfall24h(initialData.rainfall_24h || '');
        setForecast(initialData.forecast || '');
        setSectionStatus(initialStatus);
      }
      setLoaded(true);
    } catch (err) {
      console.error('Failed to load incident data:', err);
      setLoaded(true);
    }
  }, [sitrepId, initialData, initialStatus]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Build consolidated data object
  const buildData = useCallback(() => ({
    affected_population: affectedPop,
    damaged_houses: damagedHouses,
    inside_ecs: insideEcs,
    outside_ecs: outsideEcs,
    age_distribution: ageDist,
    sector_breakdown: sectorDist,
    roads,
    power,
    flooded_areas: floodedAreas,
    water_interruptions: waterInterrupts,
    bulletin_number: bulletinNum,
    signal_level: signalLevel,
    rainfall_24h: rainfall24h,
    forecast
  }), [affectedPop, damagedHouses, insideEcs, outsideEcs, ageDist, sectorDist, roads, power, floodedAreas, waterInterrupts, bulletinNum, signalLevel, rainfall24h, forecast]);

  // Emit changes to parent workspace
  const emit = useCallback((nextData) => {
    if (onDataChange) onDataChange(nextData);
  }, [onDataChange]);

  // Save to incident_data table
  const handleSave = useCallback(async (newStatus) => {
    if (!canEdit) return;
    setSaving(true);
    setMsg({ text: '', type: '' });
    try {
      const payloadData = buildData();
      const validation = validateIncidentData({ ...payloadData, status: newStatus });
      if (!validation.isValid) {
        throw new Error(validation.errors.join('. '));
      }

      const saved = await upsertIncidentData(
        sitrepId,
        incidentId,
        user?.id,
        { ...payloadData, status: newStatus }
      );

      setSectionStatus(saved.status);
      setMsg({
        text: newStatus === 'COMPLETED' ? 'Submitted for review.' : 'Draft saved.',
        type: 'success'
      });
      if (onSaved) onSaved(payloadData, newStatus);
    } catch (err) {
      setMsg({ text: `Failed to save: ${err.message}`, type: 'error' });
    } finally {
      setSaving(false);
    }
  }, [canEdit, sitrepId, incidentId, user, buildData, onSaved]);

  // Generic array field handlers
  const handleAddArrayItem = (setter, newItem) => {
    setter((prev) => [...prev, newItem]);
  };
  const handleUpdateArrayItem = (setter, idx, field, value) => {
    setter((prev) => prev.map((item, i) => i === idx ? { ...item, [field]: value } : item));
  };
  const handleRemoveArrayItem = (setter, idx) => {
    setter((prev) => prev.filter((_, i) => i !== idx));
  };

  // Barangay: Affected Population
  const handleAddAffected = () => handleAddArrayItem(setAffectedPop, { barangay: BUTUAN_BARANGAYS[0] || '', families: 0, persons: 0 });
  const handleUpdateAffected = (idx, field, value) => handleUpdateArrayItem(setAffectedPop, idx, field, value);
  const handleRemoveAffected = (idx) => handleRemoveArrayItem(setAffectedPop, idx);

  // Barangay: Damaged Houses
  const handleAddDamaged = () => handleAddArrayItem(setDamagedHouses, { barangay: BUTUAN_BARANGAYS[0] || '', totally: 0, partially: 0 });
  const handleUpdateDamaged = (idx, field, value) => handleUpdateArrayItem(setDamagedHouses, idx, field, value);
  const handleRemoveDamaged = (idx) => handleRemoveArrayItem(setDamagedHouses, idx);

  // CSWD: Inside ECs
  const handleAddInsideEc = () => handleAddArrayItem(setInsideEcs, {
    ec_name: '', location_barangay: BUTUAN_BARANGAYS[0] || '',
    families_cum: 0, families_now: 0, persons_cum: 0, persons_now: 0,
    origin_barangay: BUTUAN_BARANGAYS[0] || '', remarks: ''
  });
  const handleUpdateInsideEc = (idx, field, value) => handleUpdateArrayItem(setInsideEcs, idx, field, value);
  const handleRemoveInsideEc = (idx) => handleRemoveArrayItem(setInsideEcs, idx);

  // CSWD: Outside ECs
  const handleAddOutsideEc = () => handleAddArrayItem(setOutsideEcs, {
    host_residence: '', families_cum: 0, families_now: 0,
    persons_cum: 0, persons_now: 0, origin_barangay: BUTUAN_BARANGAYS[0] || ''
  });
  const handleUpdateOutsideEc = (idx, field, value) => handleUpdateArrayItem(setOutsideEcs, idx, field, value);
  const handleRemoveOutsideEc = (idx) => handleRemoveArrayItem(setOutsideEcs, idx);

  // CSWD: Age Distribution
  const handleAgeChange = (cat, gender, value) => {
    setAgeDist((prev) => ({ ...prev, [`${cat}_${gender}`]: Number(value || 0) }));
  };

  // CSWD: Sector Breakdown
  const handleSectorChange = (key, value) => {
    setSectorDist((prev) => ({ ...prev, [key]: Number(value || 0) }));
  };

  // CGSD: Roads
  const handleAddRoad = () => handleAddArrayItem(setRoads, { affected_area: '', description: '', status: 'NOT PASSABLE', actions_taken: '', remarks: '' });
  const handleUpdateRoad = (idx, field, value) => handleUpdateArrayItem(setRoads, idx, field, value);
  const handleRemoveRoad = (idx) => handleRemoveArrayItem(setRoads, idx);

  // CGSD: Power
  const handleAddPower = () => handleAddArrayItem(setPower, { barangay: BUTUAN_BARANGAYS[0] || '', time_interrupted: '', time_restored: '', status: 'OUTAGE', remarks: '' });
  const handleUpdatePower = (idx, field, value) => handleUpdateArrayItem(setPower, idx, field, value);
  const handleRemovePower = (idx) => handleRemoveArrayItem(setPower, idx);

  // CAVD: Flooded Areas
  const handleAddFlooded = () => handleAddArrayItem(setFloodedAreas, { barangay: BUTUAN_BARANGAYS[0] || '', sitio: '', water_level: 'KNEE DEEP', agri_damage_cost: 0, remarks: '' });
  const handleUpdateFlooded = (idx, field, value) => handleUpdateArrayItem(setFloodedAreas, idx, field, field === 'agri_damage_cost' ? Number(value || 0) : value);
  const handleRemoveFlooded = (idx) => handleRemoveArrayItem(setFloodedAreas, idx);

  // BCWD: Water Interruptions
  const handleAddWater = () => handleAddArrayItem(setWaterInterrupts, { barangay: BUTUAN_BARANGAYS[0] || '', time_interrupted: '', time_restored: '', status: 'OUTAGE', remarks: '' });
  const handleUpdateWater = (idx, field, value) => handleUpdateArrayItem(setWaterInterrupts, idx, field, value);
  const handleRemoveWater = (idx) => handleRemoveArrayItem(setWaterInterrupts, idx);

  // PAGASA handlers
  const handleBulletinChange = (value) => { setBulletinNum(value); emit({ bulletin_number: value }); };
  const handleSignalChange = (value) => { setSignalLevel(value); emit({ signal_level: value }); };
  const handleRainfallChange = (value) => { setRainfall24h(value); emit({ rainfall_24h: value }); };
  const handleForecastChange = (value) => { setForecast(value); emit({ forecast: value }); };

  const renderSectionHeader = (title, description, addButton) => (
    <div className="flex items-center justify-between mb-3">
      <div>
        <h5 className="text-xs font-bold uppercase tracking-wide text-slate-800">{title}</h5>
        <p className="text-[11px] text-slate-500 mt-0.5">{description}</p>
      </div>
      {canEdit && addButton}
    </div>
  );

  const renderDeleteBtn = (onDelete) => (
    <button type="button" onClick={onDelete} className="font-bold text-rose-600 hover:text-rose-800">✕</button>
  );

  if (!loaded) {
    return <div className="p-8 text-center text-slate-500">Loading incident data...</div>;
  }

  return (
    <div className="space-y-5">
      {/* Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Incident Data Consolidation</h4>
          <p className="text-xs text-slate-500">
            All department-originated data fields unified in one section. CDRRMD encoder manages all inputs.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
            sectionStatus === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
            sectionStatus === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-800' :
            'bg-slate-100 text-slate-600'
          }`}>
            {sectionStatus.replace('_', ' ')}
          </span>
          {canEdit && (
            <div className="flex gap-2">
              <button type="button" onClick={() => handleSave('IN_PROGRESS')} disabled={saving}
                className="rounded bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                {saving ? 'Saving...' : 'Save draft'}
              </button>
              <button type="button" onClick={() => handleSave('COMPLETED')} disabled={saving}
                className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                Submit for review
              </button>
            </div>
          )}
        </div>
      </div>

      {msg.text && (
        <div className={`rounded-lg border p-3 text-xs font-medium ${
          msg.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
        }`}>
          {msg.text}
        </div>
      )}

      {/* 1. BARANGAY: Affected Population */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {renderSectionHeader(
          'Affected Population per Barangay',
          'Record affected families and persons per barangay',
          <button type="button" onClick={handleAddAffected} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">+ Add barangay</button>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Barangay</th>
                <th className="w-32 p-2 text-right">Affected families</th>
                <th className="w-32 p-2 text-right">Affected persons</th>
                {canEdit && <th className="w-10 p-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {affectedPop.length === 0 ? (
                <tr><td colSpan={4} className="p-4 text-center italic text-slate-400">No barangay population recorded yet.</td></tr>
              ) : (
                affectedPop.map((r, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={r.barangay} onChange={(e) => handleUpdateAffected(i, 'barangay', e.target.value)} className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-medium">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : r.barangay}
                    </td>
                    <td className="p-2 text-right">
                      {canEdit ? (
                        <input type="number" min="0" value={r.families} onChange={(e) => handleUpdateAffected(i, 'families', Number(e.target.value))} className="w-full rounded border border-slate-300 px-2 py-1 text-right font-mono" />
                      ) : r.families}
                    </td>
                    <td className="p-2 text-right">
                      {canEdit ? (
                        <input type="number" min="0" value={r.persons} onChange={(e) => handleUpdateAffected(i, 'persons', Number(e.target.value))} className="w-full rounded border border-slate-300 px-2 py-1 text-right font-mono" />
                      ) : r.persons}
                    </td>
                    {canEdit && <td className="p-2 text-right">{renderDeleteBtn(() => handleRemoveAffected(i))}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. BARANGAY: Damaged Houses */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {renderSectionHeader(
          'Damaged Houses per Barangay',
          'Record totally and partially damaged houses per barangay',
          <button type="button" onClick={handleAddDamaged} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">+ Add barangay</button>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Barangay</th>
                <th className="w-32 p-2 text-right">Totally damaged</th>
                <th className="w-32 p-2 text-right">Partially damaged</th>
                <th className="w-28 p-2 text-right">Total</th>
                {canEdit && <th className="w-10 p-2 text-right"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {damagedHouses.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-center italic text-slate-400">No damaged houses recorded.</td></tr>
              ) : (
                damagedHouses.map((d, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={d.barangay} onChange={(e) => handleUpdateDamaged(i, 'barangay', e.target.value)} className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-medium">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : d.barangay}
                    </td>
                    <td className="p-2 text-right">
                      {canEdit ? (
                        <input type="number" min="0" value={d.totally} onChange={(e) => handleUpdateDamaged(i, 'totally', e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1 text-right font-mono" />
                      ) : d.totally}
                    </td>
                    <td className="p-2 text-right">
                      {canEdit ? (
                        <input type="number" min="0" value={d.partially} onChange={(e) => handleUpdateDamaged(i, 'partially', e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1 text-right font-mono" />
                      ) : d.partially}
                    </td>
                    <td className="p-2 text-right font-mono font-bold text-slate-800">
                      {(Number(d.totally) || 0) + (Number(d.partially) || 0)}
                    </td>
                    {canEdit && <td className="p-2 text-right">{renderDeleteBtn(() => handleRemoveDamaged(i))}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. CSWD: Inside Evacuation Centers */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {renderSectionHeader(
          'Inside Evacuation Centers',
          'Track evacuation center occupancy and demographics',
          <button type="button" onClick={handleAddInsideEc} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">+ Add EC</button>
        )}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">EC name / location</th>
                <th className="p-2">Barangay</th>
                <th className="w-20 p-2 text-right">Fam cum</th>
                <th className="w-20 p-2 text-right">Fam now</th>
                <th className="w-20 p-2 text-right">Per cum</th>
                <th className="w-20 p-2 text-right">Per now</th>
                <th className="p-2">Origin</th>
                <th className="p-2">Remarks</th>
                {canEdit && <th className="w-10 p-2 text-right"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {insideEcs.length === 0 ? (
                <tr><td colSpan={9} className="p-4 text-center italic text-slate-400">No evacuation centers registered.</td></tr>
              ) : (
                insideEcs.map((ec, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="e.g. Butuan Gym" value={ec.ec_name} onChange={(e) => handleUpdateInsideEc(i, 'ec_name', e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1" />
                      ) : ec.ec_name}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={ec.location_barangay} onChange={(e) => handleUpdateInsideEc(i, 'location_barangay', e.target.value)} className="w-full rounded border border-slate-300 bg-white px-2 py-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : ec.location_barangay}
                    </td>
                    {['families_cum', 'families_now', 'persons_cum', 'persons_now'].map((field) => (
                      <td key={field} className="p-2 text-right font-mono">
                        {canEdit ? (
                          <input type="number" min="0" value={ec[field]} onChange={(e) => handleUpdateInsideEc(i, field, Number(e.target.value))} className="w-16 rounded border border-slate-300 px-1 text-right" />
                        ) : ec[field]}
                      </td>
                    ))}
                    <td className="p-2">
                      {canEdit ? (
                        <select value={ec.origin_barangay} onChange={(e) => handleUpdateInsideEc(i, 'origin_barangay', e.target.value)} className="w-full rounded border border-slate-300 bg-white px-2 py-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : ec.origin_barangay}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Notes" value={ec.remarks || ''} onChange={(e) => handleUpdateInsideEc(i, 'remarks', e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1" />
                      ) : ec.remarks || ''}
                    </td>
                    {canEdit && <td className="p-2 text-right">{renderDeleteBtn(() => handleRemoveInsideEc(i))}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. CSWD: Outside Evacuation Centers */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {renderSectionHeader(
          'Outside Evacuation Centers',
          'Track displaced persons staying with relatives/friends',
          <button type="button" onClick={handleAddOutsideEc} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">+ Add entry</button>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Host Residence / Barangay</th>
                <th className="w-20 p-2 text-right">Fam cum</th>
                <th className="w-20 p-2 text-right">Fam now</th>
                <th className="w-20 p-2 text-right">Per cum</th>
                <th className="w-20 p-2 text-right">Per now</th>
                <th className="p-2">Origin</th>
                {canEdit && <th className="w-10 p-2 text-right"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {outsideEcs.length === 0 ? (
                <tr><td colSpan={7} className="p-4 text-center italic text-slate-400">No outside EC displacements reported.</td></tr>
              ) : (
                outsideEcs.map((o, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Host residence / Barangay" value={o.host_residence} onChange={(e) => handleUpdateOutsideEc(i, 'host_residence', e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1" />
                      ) : o.host_residence}
                    </td>
                    {['families_cum', 'families_now', 'persons_cum', 'persons_now'].map((field) => (
                      <td key={field} className="p-2 text-right font-mono">
                        {canEdit ? (
                          <input type="number" min="0" value={o[field]} onChange={(e) => handleUpdateOutsideEc(i, field, Number(e.target.value))} className="w-16 rounded border border-slate-300 px-1 text-right" />
                        ) : o[field]}
                      </td>
                    ))}
                    <td className="p-2">
                      {canEdit ? (
                        <select value={o.origin_barangay} onChange={(e) => handleUpdateOutsideEc(i, 'origin_barangay', e.target.value)} className="w-full rounded border border-slate-300 bg-white px-2 py-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : o.origin_barangay}
                    </td>
                    {canEdit && <td className="p-2 text-right">{renderDeleteBtn(() => handleRemoveOutsideEc(i))}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. CSWD: Age Distribution & Sector Breakdown */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h5 className="text-xs font-bold uppercase text-slate-800">Age Distribution of Evacuees (Inside ECs)</h5>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { label: 'Infants (0-6 months)', key: 'infants' },
              { label: 'Toddlers (7mo-2yrs)', key: 'toddlers' },
              { label: 'Pre-schoolers (3-5yrs)', key: 'preschoolers' },
              { label: 'School Age (6-12yrs)', key: 'children' },
              { label: 'Teenagers (13-17yrs)', key: 'teenagers' },
              { label: 'Adults (18-59yrs)', key: 'adults' },
              { label: 'Senior Citizens (60+)', key: 'seniors' }
            ].map(({ label, key }) => (
              <div key={key} className="rounded-lg border bg-slate-50 p-2">
                <span className="font-bold capitalize text-slate-700">{label}:</span>
                <div className="mt-1 flex gap-2">
                  <input type="number" min="0" placeholder="M" disabled={!canEdit} value={ageDist[`${key}_m`] || 0} onChange={(e) => handleAgeChange(key, 'm', e.target.value)} className="w-1/2 rounded border p-1 text-right font-mono" />
                  <input type="number" min="0" placeholder="F" disabled={!canEdit} value={ageDist[`${key}_f`] || 0} onChange={(e) => handleAgeChange(key, 'f', e.target.value)} className="w-1/2 rounded border p-1 text-right font-mono" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h5 className="text-xs font-bold uppercase text-slate-800">Vulnerable Sectors (Inside ECs)</h5>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { label: 'Pregnant', key: 'pregnant', single: true },
              { label: 'Unaccompanied Minors', key: 'unaccompanied', single: false },
              { label: 'Persons with Disabilities', key: 'pwds', single: false },
              { label: 'Solo Parents', key: 'solo', single: false },
              { label: 'Indigenous Peoples', key: 'indigenous', single: false }
            ].map(({ label, key, single }) => (
              <div key={key} className="flex items-center justify-between rounded-lg border bg-slate-50 p-2">
                <span className="text-[10px] font-medium uppercase text-slate-700">{label}</span>
                {single ? (
                  <input type="number" min="0" disabled={!canEdit} value={sectorDist[key] || 0} onChange={(e) => handleSectorChange(key, Number(e.target.value))} className="w-16 rounded border p-1 text-right font-mono" />
                ) : (
                  <div className="flex gap-1">
                    <input type="number" min="0" placeholder="M" disabled={!canEdit} value={sectorDist[`${key}_m`] || 0} onChange={(e) => handleSectorChange(`${key}_m`, Number(e.target.value))} className="w-12 rounded border p-1 text-right font-mono" />
                    <input type="number" min="0" placeholder="F" disabled={!canEdit} value={sectorDist[`${key}_f`] || 0} onChange={(e) => handleSectorChange(`${key}_f`, Number(e.target.value))} className="w-12 rounded border p-1 text-right font-mono" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6. CGSD: Roads and Bridges */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {renderSectionHeader(
          'Roads and Bridges Passability',
          'Track affected roads, bridges, and passability status',
          <button type="button" onClick={handleAddRoad} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">+ Add road / bridge</button>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Road / bridge area</th>
                <th className="p-2">Description</th>
                <th className="p-2">Passability status</th>
                <th className="p-2">Actions taken</th>
                <th className="p-2">Remarks</th>
                {canEdit && <th className="w-10 p-2"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {roads.length === 0 ? (
                <tr><td colSpan={6} className="p-4 text-center italic text-slate-400">All roads normal.</td></tr>
              ) : (
                roads.map((r, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="e.g. Bancasi Highway" value={r.affected_area} onChange={(e) => handleUpdateRoad(i, 'affected_area', e.target.value)} className="w-full rounded border p-1" />
                      ) : r.affected_area}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Flooded 1ft" value={r.description} onChange={(e) => handleUpdateRoad(i, 'description', e.target.value)} className="w-full rounded border p-1" />
                      ) : r.description}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={r.status} onChange={(e) => handleUpdateRoad(i, 'status', e.target.value)} className="w-full rounded border bg-white p-1 font-medium">
                          {ROAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : r.status}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Signage posted" value={r.actions_taken} onChange={(e) => handleUpdateRoad(i, 'actions_taken', e.target.value)} className="w-full rounded border p-1" />
                      ) : r.actions_taken}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Remarks" value={r.remarks || ''} onChange={(e) => handleUpdateRoad(i, 'remarks', e.target.value)} className="w-full rounded border p-1" />
                      ) : r.remarks || ''}
                    </td>
                    {canEdit && <td className="p-2 text-right">{renderDeleteBtn(() => handleRemoveRoad(i))}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. CGSD: Power Lifelines */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {renderSectionHeader(
          'Power Lifeline Status (ANECO Grid)',
          'Track power interruptions and restoration per barangay',
          <button type="button" onClick={handleAddPower} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">+ Add power record</button>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Barangay</th>
                <th className="p-2">Date/Time Interrupted</th>
                <th className="p-2">Date/Time Restored</th>
                <th className="p-2">Status</th>
                <th className="p-2">Remarks</th>
                {canEdit && <th className="w-10 p-2"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {power.length === 0 ? (
                <tr><td colSpan={6} className="p-4 text-center italic text-slate-400">No power interruptions reported.</td></tr>
              ) : (
                power.map((p, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={p.barangay} onChange={(e) => handleUpdatePower(i, 'barangay', e.target.value)} className="w-full rounded border bg-white p-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : p.barangay}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="datetime-local" value={p.time_interrupted} onChange={(e) => handleUpdatePower(i, 'time_interrupted', e.target.value)} className="w-full rounded border p-1" />
                      ) : p.time_interrupted || '-'}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="datetime-local" value={p.time_restored} onChange={(e) => handleUpdatePower(i, 'time_restored', e.target.value)} className="w-full rounded border p-1" />
                      ) : p.time_restored || '-'}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={p.status} onChange={(e) => handleUpdatePower(i, 'status', e.target.value)} className="w-full rounded border bg-white p-1 font-medium">
                          {POWER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : p.status}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Feeder 4 tripped" value={p.remarks} onChange={(e) => handleUpdatePower(i, 'remarks', e.target.value)} className="w-full rounded border p-1" />
                      ) : p.remarks}
                    </td>
                    {canEdit && <td className="p-2 text-right">{renderDeleteBtn(() => handleRemovePower(i))}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 8. CAVD: Flooded/Landslide Areas */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {renderSectionHeader(
          'Flooded / Landslide Areas & Agricultural Damage',
          'Record flood water levels, agricultural damage costs, and affected sitios',
          <button type="button" onClick={handleAddFlooded} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">+ Add incident area</button>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Barangay</th>
                <th className="p-2">Sitio / area</th>
                <th className="p-2">Water level</th>
                <th className="p-2 text-right">Agri damage (PHP)</th>
                <th className="p-2">Remarks</th>
                {canEdit && <th className="w-10 p-2"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {floodedAreas.length === 0 ? (
                <tr><td colSpan={6} className="p-4 text-center italic text-slate-400">No agricultural / flood damage recorded.</td></tr>
              ) : (
                floodedAreas.map((f, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={f.barangay} onChange={(e) => handleUpdateFlooded(i, 'barangay', e.target.value)} className="w-full rounded border bg-white p-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : f.barangay}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Sitio Riverside" value={f.sitio} onChange={(e) => handleUpdateFlooded(i, 'sitio', e.target.value)} className="w-full rounded border p-1" />
                      ) : f.sitio}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={f.water_level} onChange={(e) => handleUpdateFlooded(i, 'water_level', e.target.value)} className="w-full rounded border bg-white p-1">
                          {WATER_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                        </select>
                      ) : f.water_level}
                    </td>
                    <td className="p-2 text-right font-mono">
                      {canEdit ? (
                        <input type="number" min="0" value={f.agri_damage_cost} onChange={(e) => handleUpdateFlooded(i, 'agri_damage_cost', e.target.value)} className="w-24 rounded border p-1 text-right font-mono" />
                      ) : (Number(f.agri_damage_cost) || 0).toLocaleString()}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Corn crops inundated" value={f.remarks} onChange={(e) => handleUpdateFlooded(i, 'remarks', e.target.value)} className="w-full rounded border p-1" />
                      ) : f.remarks}
                    </td>
                    {canEdit && <td className="p-2 text-right">{renderDeleteBtn(() => handleRemoveFlooded(i))}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 9. BCWD: Water Supply */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {renderSectionHeader(
          'Water Supply Disruptions',
          'Track water service outages and restoration per barangay',
          <button type="button" onClick={handleAddWater} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">+ Add water outage</button>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Barangay</th>
                <th className="p-2">Date/Time Interrupted</th>
                <th className="p-2">Date/Time Restored</th>
                <th className="p-2">Status</th>
                <th className="p-2">Remarks</th>
                {canEdit && <th className="w-10 p-2"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {waterInterrupts.length === 0 ? (
                <tr><td colSpan={6} className="p-4 text-center italic text-slate-400">Water distribution normal across all zones.</td></tr>
              ) : (
                waterInterrupts.map((w, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={w.barangay} onChange={(e) => handleUpdateWater(i, 'barangay', e.target.value)} className="w-full rounded border bg-white p-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : w.barangay}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="datetime-local" value={w.time_interrupted} onChange={(e) => handleUpdateWater(i, 'time_interrupted', e.target.value)} className="w-full rounded border p-1" />
                      ) : w.time_interrupted || '-'}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="datetime-local" value={w.time_restored} onChange={(e) => handleUpdateWater(i, 'time_restored', e.target.value)} className="w-full rounded border p-1" />
                      ) : w.time_restored || '-'}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={w.status} onChange={(e) => handleUpdateWater(i, 'status', e.target.value)} className="w-full rounded border bg-white p-1 font-medium">
                          {WATER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : w.status}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Taguibo River turbidity shutdown" value={w.remarks} onChange={(e) => handleUpdateWater(i, 'remarks', e.target.value)} className="w-full rounded border p-1" />
                      ) : w.remarks}
                    </td>
                    {canEdit && <td className="p-2 text-right">{renderDeleteBtn(() => handleRemoveWater(i))}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 10. PAGASA: Weather Bulletin */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h5 className="text-xs font-bold uppercase text-slate-800">Weather Bulletin (PAGASA)</h5>
            <p className="text-xs text-slate-500">Synoptic forecast, wind signals, and rainfall observations</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label>
            <span className="text-xs font-semibold text-slate-700">Bulletin number</span>
            <input type="text" disabled={!canEdit} placeholder="e.g. 05" value={bulletinNum} onChange={(e) => handleBulletinChange(e.target.value)} className={FIELD_CLASS} />
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700">Wind signal level</span>
            <select disabled={!canEdit} value={signalLevel} onChange={(e) => handleSignalChange(e.target.value)} className={FIELD_CLASS}>
              {SIGNAL_LEVELS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700">24-hour rainfall</span>
            <input type="text" disabled={!canEdit} placeholder="e.g. 120 mm" value={rainfall24h} onChange={(e) => handleRainfallChange(e.target.value)} className={FIELD_CLASS} />
          </label>
        </div>
        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Forecast</span>
          <textarea rows={3} disabled={!canEdit} placeholder="Synoptic situation and forecast discussion..." value={forecast} onChange={(e) => handleForecastChange(e.target.value)} className={FIELD_CLASS} />
        </label>
      </div>
    </div>
  );
}