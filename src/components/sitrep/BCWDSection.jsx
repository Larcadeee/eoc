// src/components/sitrep/BCWDSection.jsx
import React, { useState } from 'react';
import { supabase } from '../../services/supabase/client';
import { BUTUAN_BARANGAYS } from '../../data/ButuanBarangays';

export default function BCWDSection({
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
  const [waterInterrupts, setWaterInterruptsState] = useState(
    Array.isArray(data?.water_interruptions) ? data.water_interruptions : []
  );

  const sectionStatus = status || 'NOT_STARTED';
  const canEdit = isSupervisor || userDepartment === 'BCWD';

  const setWaterInterrupts = (next) => {
    setWaterInterruptsState(next);
    if (onDataChange) onDataChange({ ...data, water_interruptions: next });
  };

  const handleSave = async (newStatus) => {
    if (!canEdit) return;
    setSaving(true);
    setMsg({ text: '', type: '' });
    try {
      const payload = {
        sitrep_id: sitrepId,
        department: 'BCWD',
        status: newStatus,
        data: { water_interruptions: waterInterrupts },
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase
        .from('sitrep_department_entries')
        .upsert(payload, { onConflict: 'sitrep_id,department' });

      if (error) throw error;
      setMsg({ text: newStatus === 'COMPLETED' ? 'Submitted to supervisor.' : 'Draft saved.', type: 'success' });
      if (onSaved) onSaved({ ...data, water_interruptions: waterInterrupts }, newStatus);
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
          You are viewing the <strong>BCWD</strong> section in read-only mode.
        </div>
      )}

      {msg.text && (
        <div className={`rounded-lg border p-3 text-xs font-medium ${msg.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Butuan City Water District (BCWD)</h4>
          <p className="text-xs text-slate-500">Water supply distribution and service outage tracking</p>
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
          <h5 className="text-xs font-bold uppercase text-slate-800">1. Water supply disruptions</h5>
          {canEdit && (
            <button type="button" onClick={() => setWaterInterrupts([...waterInterrupts, { barangay: BUTUAN_BARANGAYS[0] || '', status: 'OUTAGE', remarks: '' }])} className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">
              + Add water outage
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="p-2">Service barangay</th>
                <th className="p-2">Supply status</th>
                <th className="p-2">Action / remarks</th>
                {canEdit && <th className="w-10 p-2"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {waterInterrupts.length === 0 ? (
                <tr><td colSpan={4} className="p-4 text-center italic text-slate-400">Water distribution normal across all zones.</td></tr>
              ) : (
                waterInterrupts.map((w, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={w.barangay} onChange={(e) => {
                          const copy = [...waterInterrupts]; copy[i] = { ...copy[i], barangay: e.target.value }; setWaterInterrupts(copy);
                        }} className="w-full rounded border bg-white p-1">
                          {BUTUAN_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      ) : w.barangay}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <select value={w.status} onChange={(e) => {
                          const copy = [...waterInterrupts]; copy[i] = { ...copy[i], status: e.target.value }; setWaterInterrupts(copy);
                        }} className="w-full rounded border bg-white p-1 font-medium">
                          <option value="OUTAGE">Interrupted / low pressure</option>
                          <option value="RESTORED">Restored</option>
                        </select>
                      ) : w.status}
                    </td>
                    <td className="p-2">
                      {canEdit ? (
                        <input type="text" placeholder="Taguibo River turbidity shutdown" value={w.remarks} onChange={(e) => {
                          const copy = [...waterInterrupts]; copy[i] = { ...copy[i], remarks: e.target.value }; setWaterInterrupts(copy);
                        }} className="w-full rounded border p-1" />
                      ) : w.remarks}
                    </td>
                    {canEdit && (
                      <td className="p-2 text-right">
                        <button type="button" onClick={() => setWaterInterrupts(waterInterrupts.filter((_, idx) => idx !== i))} className="font-bold text-rose-600">✕</button>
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
