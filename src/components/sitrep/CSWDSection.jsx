// src/components/sitrep/CSWDSection.jsx
import React, { useState } from 'react';
import { supabase } from '../../services/supabase/client';
import { BUTUAN_BARANGAYS } from '../../data/ButuanBarangays';

const DEFAULT_AGE = {
  infants_m: 0, infants_f: 0,
  children_m: 0, children_f: 0,
  adults_m: 0, adults_f: 0,
  seniors_m: 0, seniors_f: 0
};

const DEFAULT_SECTOR = {
  pregnant: 0, lactating: 0, pwds: 0, solo_parents: 0, indigenous: 0
};

export default function CSWDSection({
  sitrepId,
  userDepartment,
  isSupervisor,
  data,
  status = 'NOT_STARTED',
  onDataChange,
  onSaved
}) {
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [insideEcs, setInsideEcsState] = useState(
    Array.isArray(data?.inside_ecs) ? data.inside_ecs : []
  );
  const [ageDist, setAgeDistState] = useState({ ...DEFAULT_AGE, ...(data?.age_distribution || {}) });
  const [sectorDist, setSectorDistState] = useState({ ...DEFAULT_SECTOR, ...(data?.sector_breakdown || {}) });

  const sectionStatus = status || 'NOT_STARTED';
  const canEdit = isSupervisor || userDepartment === 'CSWD';

  const emit = (next) => {
    if (onDataChange) {
      onDataChange({
        ...data,
        inside_ecs: next.insideEcs,
        age_distribution: next.ageDist,
        sector_breakdown: next.sectorDist
      });
    }
  };

  const setInsideEcs = (next) => {
    setInsideEcsState(next);
    emit({ insideEcs: next, ageDist, sectorDist });
  };

  const setAgeDist = (next) => {
    setAgeDistState(next);
    emit({ insideEcs, ageDist: next, sectorDist });
  };

  const setSectorDist = (next) => {
    setSectorDistState(next);
    emit({ insideEcs, ageDist, sectorDist: next });
  };

  const handleAddEc = () => {
    setInsideEcs([
      ...insideEcs,
      {
        ec_name: '',
        location_barangay: BUTUAN_BARANGAYS[0] || '',
        families_cum: 0, families_now: 0,
        persons_cum: 0, persons_now: 0,
        origin_barangay: BUTUAN_BARANGAYS[0] || '',
        remarks: ''
      }
    ]);
  };

  const handleSave = async (newStatus) => {
    if (!canEdit) return;
    setSaving(true);
    setMsg({ text: '', type: '' });
    try {
      const payloadData = {
        inside_ecs: insideEcs,
        age_distribution: ageDist,
        sector_breakdown: sectorDist
      };
      const payload = {
        sitrep_id: sitrepId,
        department: 'CSWD',
        status: newStatus,
        data: payloadData,
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase
        .from('sitrep_department_entries')
        .upsert(payload, { onConflict: 'sitrep_id,department' });

      if (error) throw error;
      setMsg({
        text: newStatus === 'COMPLETED' ? 'Submitted to supervisor.' : 'Draft saved.',
        type: 'success'
      });
      if (onSaved) onSaved(payloadData, newStatus);
    } catch (err) {
      setMsg({ text: `Failed: ${err.message}`, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {!canEdit && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
          You are viewing the <strong>CSWD</strong> section in read-only mode.
        </div>
      )}

      {msg.text && (
        <div className={`rounded-lg border p-3 text-xs font-medium ${msg.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h4 className="text-sm font-bold text-slate-900">City Social Welfare and Development (CSWD)</h4>
          <p className="text-xs text-slate-500">Evacuation center tracking and displaced population demographics</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${sectionStatus === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : sectionStatus === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'}`}>
            {sectionStatus.replace('_', ' ')}
          </span>
          {canEdit && (
            <div className="flex gap-2">
              <button type="button" onClick={() => handleSave('IN_PROGRESS')} disabled={saving} className="rounded bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                {saving ? 'Saving...' : 'Save draft'}
              </button>
              <button type="button" onClick={() => handleSave('COMPLETED')} disabled={saving} className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                Submit for review
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h5 className="text-xs font-bold uppercase text-slate-800">1. Evacuation centers (inside ECs)</h5>
          {canEdit && (
            <button type="button" onClick={handleAddEc} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">
              + Add EC
            </button>
          )}
        </div>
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
                {canEdit && <th className="w-12 p-2 text-right"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {insideEcs.length === 0 ? (
                <tr><td colSpan={8} className="p-4 text-center italic text-slate-400">No evacuation centers registered.</td></tr>
              ) : (
                insideEcs.map((ec, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="e.g. Butuan Gym" value={ec.ec_name} onChange={(e) => {
                          const copy = [...insideEcs]; copy[i] = { ...copy[i], ec_name: e.target.value }; setInsideEcs(copy);
                        }} className="w-full rounded border border-slate-300 px-2 py-1" />
                      ) : ec.ec_name}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={ec.location_barangay} onChange={(e) => {
                          const copy = [...insideEcs]; copy[i] = { ...copy[i], location_barangay: e.target.value }; setInsideEcs(copy);
                        }} className="w-full rounded border border-slate-300 bg-white px-2 py-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : ec.location_barangay}
                    </td>
                    {['families_cum', 'families_now', 'persons_cum', 'persons_now'].map((field) => (
                      <td key={field} className="p-2 text-right font-mono">
                        {canEdit ? (
                          <input type="number" min="0" value={ec[field]} onChange={(e) => {
                            const copy = [...insideEcs]; copy[i] = { ...copy[i], [field]: Number(e.target.value) }; setInsideEcs(copy);
                          }} className="w-16 rounded border border-slate-300 px-1 text-right" />
                        ) : ec[field]}
                      </td>
                    ))}
                    <td className="p-2">
                      {canEdit ? (
                        <select value={ec.origin_barangay} onChange={(e) => {
                          const copy = [...insideEcs]; copy[i] = { ...copy[i], origin_barangay: e.target.value }; setInsideEcs(copy);
                        }} className="w-full rounded border border-slate-300 bg-white px-2 py-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : ec.origin_barangay}
                    </td>
                    {canEdit && (
                      <td className="p-2 text-right">
                        <button type="button" onClick={() => setInsideEcs(insideEcs.filter((_, idx) => idx !== i))} className="font-bold text-rose-600">✕</button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h5 className="text-xs font-bold uppercase text-slate-800">2. Age profile of evacuees</h5>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {['infants', 'children', 'adults', 'seniors'].map((cat) => (
              <div key={cat} className="rounded-lg border bg-slate-50 p-2">
                <span className="font-bold capitalize text-slate-700">{cat}:</span>
                <div className="mt-1 flex gap-2">
                  <input type="number" min="0" placeholder="M" disabled={!canEdit} value={ageDist[`${cat}_m`] || 0} onChange={(e) => setAgeDist({ ...ageDist, [`${cat}_m`]: Number(e.target.value) })} className="w-1/2 rounded border p-1 text-right font-mono" />
                  <input type="number" min="0" placeholder="F" disabled={!canEdit} value={ageDist[`${cat}_f`] || 0} onChange={(e) => setAgeDist({ ...ageDist, [`${cat}_f`]: Number(e.target.value) })} className="w-1/2 rounded border p-1 text-right font-mono" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h5 className="text-xs font-bold uppercase text-slate-800">3. Vulnerable sectors</h5>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {Object.keys(sectorDist).map((key) => (
              <div key={key} className="flex items-center justify-between rounded-lg border bg-slate-50 p-2">
                <span className="text-[10px] font-medium uppercase text-slate-700">{key.replace('_', ' ')}</span>
                <input type="number" min="0" disabled={!canEdit} value={sectorDist[key] || 0} onChange={(e) => setSectorDist({ ...sectorDist, [key]: Number(e.target.value) })} className="w-16 rounded border p-1 text-right font-mono" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
