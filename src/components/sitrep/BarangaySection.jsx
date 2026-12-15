// src/components/sitrep/BarangaySection.jsx
import React, { useState } from 'react';
import { supabase } from '../../services/supabase/client';
import { BUTUAN_BARANGAYS } from '../../data/ButuanBarangays';

export default function BarangaySection({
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
  const [affectedPop, setAffectedPopState] = useState(
    Array.isArray(data?.affected_population) ? data.affected_population : []
  );
  const [damagedHouses, setDamagedHousesState] = useState(
    Array.isArray(data?.damaged_houses) ? data.damaged_houses : []
  );

  const sectionStatus = status || 'NOT_STARTED';
  const canEdit = isSupervisor || userDepartment === 'BARANGAY';

  const emit = (nextAffected, nextDamaged) => {
    if (onDataChange) {
      onDataChange({
        ...data,
        affected_population: nextAffected,
        damaged_houses: nextDamaged
      });
    }
  };

  const setAffectedPop = (next) => {
    setAffectedPopState(next);
    emit(next, damagedHouses);
  };

  const setDamagedHouses = (next) => {
    setDamagedHousesState(next);
    emit(affectedPop, next);
  };

  const handleAddAffectedRow = () => {
    setAffectedPop([...affectedPop, { barangay: BUTUAN_BARANGAYS[0] || '', families: 0, persons: 0 }]);
  };

  const handleUpdateAffected = (idx, field, value) => {
    const copy = affectedPop.map((row, i) => (i === idx ? { ...row, [field]: value } : row));
    if (field === 'families' && (!copy[idx].persons || Number(copy[idx].persons) === 0)) {
      copy[idx] = { ...copy[idx], persons: Number(value || 0) * 4 };
    }
    setAffectedPop(copy);
  };

  const handleRemoveAffected = (idx) => {
    setAffectedPop(affectedPop.filter((_, i) => i !== idx));
  };

  const handleAddDamagedRow = () => {
    setDamagedHouses([...damagedHouses, { barangay: BUTUAN_BARANGAYS[0] || '', totally: 0, partially: 0 }]);
  };

  const handleUpdateDamaged = (idx, field, value) => {
    const copy = damagedHouses.map((row, i) => (i === idx ? { ...row, [field]: Number(value || 0) } : row));
    setDamagedHouses(copy);
  };

  const handleRemoveDamaged = (idx) => {
    setDamagedHouses(damagedHouses.filter((_, i) => i !== idx));
  };

  const handleSave = async (newStatus) => {
    if (!canEdit) return;
    setSaving(true);
    setMsg({ text: '', type: '' });
    try {
      const payload = {
        sitrep_id: sitrepId,
        department: 'BARANGAY',
        status: newStatus,
        data: {
          affected_population: affectedPop,
          damaged_houses: damagedHouses
        },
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
      if (onSaved) {
        onSaved({ affected_population: affectedPop, damaged_houses: damagedHouses }, newStatus);
      }
    } catch (err) {
      setMsg({ text: `Failed to save: ${err.message}`, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {!canEdit && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
          You are viewing the <strong>BARANGAY</strong> section in read-only mode. Only assigned barangay encoders or supervisors can edit this section.
        </div>
      )}

      {msg.text && (
        <div className={`rounded-lg border p-3 text-xs font-medium ${msg.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Barangay Clearance & Population Statistics</h4>
          <p className="text-xs text-slate-500">Record affected population and damaged housing per barangay</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${sectionStatus === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : sectionStatus === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'}`}>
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

      <div className="space-y-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h5 className="text-xs font-bold uppercase tracking-wide text-slate-800">1. Affected population per barangay</h5>
          {canEdit && (
            <button type="button" onClick={handleAddAffectedRow} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">
              + Add barangay
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Barangay</th>
                <th className="w-32 p-2 text-right">Affected families</th>
                <th className="w-32 p-2 text-right">Affected persons</th>
                {canEdit && <th className="w-16 p-2 text-right">Action</th>}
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
                    {canEdit && (
                      <td className="p-2 text-right">
                        <button type="button" onClick={() => handleRemoveAffected(i)} className="px-1 font-bold text-rose-600">✕</button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h5 className="text-xs font-bold uppercase tracking-wide text-slate-800">2. Damaged houses per barangay</h5>
          {canEdit && (
            <button type="button" onClick={handleAddDamagedRow} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">
              + Add barangay
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Barangay</th>
                <th className="w-32 p-2 text-right">Totally damaged</th>
                <th className="w-32 p-2 text-right">Partially damaged</th>
                <th className="w-28 p-2 text-right">Total</th>
                {canEdit && <th className="w-16 p-2 text-right">Action</th>}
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
                    {canEdit && (
                      <td className="p-2 text-right">
                        <button type="button" onClick={() => handleRemoveDamaged(i)} className="px-1 font-bold text-rose-600">✕</button>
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
