// src/components/sitrep/CGSDSection.jsx
import React, { useState } from 'react';
import { supabase } from '../../services/supabase/client';
import { BUTUAN_BARANGAYS } from '../../data/ButuanBarangays';

export default function CGSDSection({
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
  const [roads, setRoadsState] = useState(Array.isArray(data?.roads) ? data.roads : []);
  const [power, setPowerState] = useState(Array.isArray(data?.power) ? data.power : []);

  const sectionStatus = status || 'NOT_STARTED';
  const canEdit = isSupervisor || userDepartment === 'CGSD';

  const emit = (next) => {
    if (onDataChange) onDataChange({ ...data, roads: next.roads, power: next.power });
  };

  const setRoads = (next) => {
    setRoadsState(next);
    emit({ roads: next, power });
  };

  const setPower = (next) => {
    setPowerState(next);
    emit({ roads, power: next });
  };

  const handleSave = async (newStatus) => {
    if (!canEdit) return;
    setSaving(true);
    setMsg({ text: '', type: '' });
    try {
      const payloadData = { roads, power };
      const payload = {
        sitrep_id: sitrepId,
        department: 'CGSD',
        status: newStatus,
        data: payloadData,
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase
        .from('sitrep_department_entries')
        .upsert(payload, { onConflict: 'sitrep_id,department' });

      if (error) throw error;
      setMsg({ text: newStatus === 'COMPLETED' ? 'Submitted to supervisor.' : 'Draft saved.', type: 'success' });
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
          You are viewing the <strong>CGSD</strong> section in read-only mode.
        </div>
      )}

      {msg.text && (
        <div className={`rounded-lg border p-3 text-xs font-medium ${msg.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h4 className="text-sm font-bold text-slate-900">City General Services Department (CGSD)</h4>
          <p className="text-xs text-slate-500">Lifelines: roads, bridges, and electrical power grid status</p>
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
          <h5 className="text-xs font-bold uppercase text-slate-800">1. Roads and bridges passability</h5>
          {canEdit && (
            <button type="button" onClick={() => setRoads([...roads, { affected_area: '', description: '', status: 'NOT PASSABLE', actions_taken: '' }])} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">
              + Add road / bridge
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Road / bridge area</th>
                <th className="p-2">Description</th>
                <th className="p-2">Passability status</th>
                <th className="p-2">Actions taken</th>
                {canEdit && <th className="w-10 p-2"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {roads.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-center italic text-slate-400">All roads normal.</td></tr>
              ) : (
                roads.map((r, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="e.g. Bancasi Highway" value={r.affected_area} onChange={(e) => {
                          const copy = [...roads]; copy[i] = { ...copy[i], affected_area: e.target.value }; setRoads(copy);
                        }} className="w-full rounded border p-1" />
                      ) : r.affected_area}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Flooded 1ft" value={r.description} onChange={(e) => {
                          const copy = [...roads]; copy[i] = { ...copy[i], description: e.target.value }; setRoads(copy);
                        }} className="w-full rounded border p-1" />
                      ) : r.description}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={r.status} onChange={(e) => {
                          const copy = [...roads]; copy[i] = { ...copy[i], status: e.target.value }; setRoads(copy);
                        }} className="w-full rounded border bg-white p-1 font-medium">
                          <option value="NOT PASSABLE">Not passable</option>
                          <option value="PASSABLE TO HEAVY VEHICLES ONLY">Passable to heavy vehicles only</option>
                          <option value="PASSABLE TO ALL VEHICLES">Passable to all vehicles</option>
                        </select>
                      ) : r.status}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Signage posted" value={r.actions_taken} onChange={(e) => {
                          const copy = [...roads]; copy[i] = { ...copy[i], actions_taken: e.target.value }; setRoads(copy);
                        }} className="w-full rounded border p-1" />
                      ) : r.actions_taken}
                    </td>
                    {canEdit && (
                      <td className="p-2 text-right">
                        <button type="button" onClick={() => setRoads(roads.filter((_, idx) => idx !== i))} className="font-bold text-rose-600">✕</button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h5 className="text-xs font-bold uppercase text-slate-800">2. Power lifeline status (ANECO grid)</h5>
          {canEdit && (
            <button type="button" onClick={() => setPower([...power, { barangay: BUTUAN_BARANGAYS[0] || '', status: 'OUTAGE', remarks: '' }])} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">
              + Add power record
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Barangay</th>
                <th className="p-2">Power status</th>
                <th className="p-2">Remarks / restoration time</th>
                {canEdit && <th className="w-10 p-2"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {power.length === 0 ? (
                <tr><td colSpan={4} className="p-4 text-center italic text-slate-400">No power interruptions reported.</td></tr>
              ) : (
                power.map((p, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={p.barangay} onChange={(e) => {
                          const copy = [...power]; copy[i] = { ...copy[i], barangay: e.target.value }; setPower(copy);
                        }} className="w-full rounded border bg-white p-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : p.barangay}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={p.status} onChange={(e) => {
                          const copy = [...power]; copy[i] = { ...copy[i], status: e.target.value }; setPower(copy);
                        }} className="w-full rounded border bg-white p-1 font-medium">
                          <option value="OUTAGE">Interrupted / outage</option>
                          <option value="RESTORED">Restored</option>
                        </select>
                      ) : p.status}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Feeder 4 tripped" value={p.remarks} onChange={(e) => {
                          const copy = [...power]; copy[i] = { ...copy[i], remarks: e.target.value }; setPower(copy);
                        }} className="w-full rounded border p-1" />
                      ) : p.remarks}
                    </td>
                    {canEdit && (
                      <td className="p-2 text-right">
                        <button type="button" onClick={() => setPower(power.filter((_, idx) => idx !== i))} className="font-bold text-rose-600">✕</button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
