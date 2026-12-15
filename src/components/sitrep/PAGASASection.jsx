// src/components/sitrep/PAGASASection.jsx
import React, { useState } from 'react';
import { supabase } from '../../services/supabase/client';

const FIELD_CLASS =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100';

export default function PAGASASection({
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
  const [bulletinNum, setBulletinNumState] = useState(data?.bulletin_number || '');
  const [signalLevel, setSignalLevelState] = useState(data?.signal_level || 'None');
  const [rainfall24h, setRainfall24hState] = useState(data?.rainfall_24h || '');
  const [forecast, setForecastState] = useState(data?.forecast || '');

  const sectionStatus = status || 'NOT_STARTED';
  const canEdit = isSupervisor || userDepartment === 'PAGASA';

  const emit = (next) => {
    if (onDataChange) {
      onDataChange({
        ...data,
        bulletin_number: next.bulletinNum,
        signal_level: next.signalLevel,
        rainfall_24h: next.rainfall24h,
        forecast: next.forecast
      });
    }
  };

  const setBulletinNum = (value) => {
    setBulletinNumState(value);
    emit({ bulletinNum: value, signalLevel, rainfall24h, forecast });
  };

  const setSignalLevel = (value) => {
    setSignalLevelState(value);
    emit({ bulletinNum, signalLevel: value, rainfall24h, forecast });
  };

  const setRainfall24h = (value) => {
    setRainfall24hState(value);
    emit({ bulletinNum, signalLevel, rainfall24h: value, forecast });
  };

  const setForecast = (value) => {
    setForecastState(value);
    emit({ bulletinNum, signalLevel, rainfall24h, forecast: value });
  };

  const handleSave = async (newStatus) => {
    if (!canEdit) return;
    setSaving(true);
    setMsg({ text: '', type: '' });
    try {
      const payloadData = {
        bulletin_number: bulletinNum,
        signal_level: signalLevel,
        rainfall_24h: rainfall24h,
        forecast
      };
      const payload = {
        sitrep_id: sitrepId,
        department: 'PAGASA',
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
          You are viewing the <strong>PAGASA</strong> section in read-only mode.
        </div>
      )}

      {msg.text && (
        <div className={`rounded-lg border p-3 text-xs font-medium ${msg.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h4 className="text-sm font-bold text-slate-900">DOST-PAGASA Weather Bulletins</h4>
          <p className="text-xs text-slate-500">Synoptic forecast, wind signals, and rainfall observations</p>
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label>
            <span className="text-xs font-semibold text-slate-700">Bulletin number</span>
            <input
              type="text"
              disabled={!canEdit}
              placeholder="e.g. 05"
              value={bulletinNum}
              onChange={(event) => setBulletinNum(event.target.value)}
              className={FIELD_CLASS}
            />
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700">Wind signal level</span>
            <select
              disabled={!canEdit}
              value={signalLevel}
              onChange={(event) => setSignalLevel(event.target.value)}
              className={FIELD_CLASS}
            >
              <option value="None">None</option>
              <option value="Signal No. 1">Signal No. 1</option>
              <option value="Signal No. 2">Signal No. 2</option>
              <option value="Signal No. 3">Signal No. 3</option>
              <option value="Signal No. 4">Signal No. 4</option>
            </select>
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700">24-hour rainfall</span>
            <input
              type="text"
              disabled={!canEdit}
              placeholder="e.g. 120 mm"
              value={rainfall24h}
              onChange={(event) => setRainfall24h(event.target.value)}
              className={FIELD_CLASS}
            />
          </label>
        </div>
        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Forecast</span>
          <textarea
            rows={3}
            disabled={!canEdit}
            placeholder="Synoptic situation and forecast discussion..."
            value={forecast}
            onChange={(event) => setForecast(event.target.value)}
            className={FIELD_CLASS}
          />
        </label>
      </div>
    </div>
  );
}
