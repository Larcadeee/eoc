// src/components/sitrep/IncidentInformationSection.jsx
import { BUTUAN_BARANGAYS } from '../../data/ButuanBarangays';
import {
  HAZARD_TYPES,
  REPORT_TYPES,
  SEVERITY_LEVELS,
  SEVERITY_STYLES,
  reportTypeLabel
} from '../../services/reportWorkspaceService';

const FIELD_CLASS =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100';

export default function IncidentInformationSection({ value, onChange, readOnly, reportNumber }) {
  const fieldId = (name) => `incident-${name}`;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Section 1. Incident information</h2>
        </div>
        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-mono text-[10px] font-bold text-slate-600">
          Report #{reportNumber}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        <label className="sm:col-span-2 lg:col-span-3">
          <span className="text-xs font-semibold text-slate-700">
            Incident title <span className="text-rose-600">*</span>
          </span>
          <input
            id={fieldId('title')}
            type="text"
            required
            disabled={readOnly}
            placeholder="e.g. Typhoon Bising / Agusan River overflow"
            value={value.title}
            onChange={(event) => onChange({ title: event.target.value })}
            className={FIELD_CLASS}
          />
          {!value.title.trim() && (
            <span className="mt-1 block text-[11px] font-medium text-rose-600">
              A title is required before the inputs can be saved.
            </span>
          )}
        </label>

        <label className="sm:col-span-2 lg:col-span-3">
          <span className="text-xs font-semibold text-slate-700">
            SitRep Number <span className="text-rose-600">*</span>
          </span>
          <input
            id={fieldId('report-number')}
            type="number"
            required
            disabled={readOnly}
            min="1"
            step="1"
            placeholder="e.g. 1, 2, 3..."
            value={value.reportNumber || ''}
            onChange={(event) => onChange({ reportNumber: Number(event.target.value) || null })}
            className={FIELD_CLASS}
          />
        </label>

        <label>
          <span className="text-xs font-semibold text-slate-700">Type</span>
          <select
            id={fieldId('report-type')}
            disabled={readOnly}
            value={value.reportType}
            onChange={(event) => onChange({ reportType: event.target.value })}
            className={FIELD_CLASS}
          >
            {REPORT_TYPES.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <span className="mt-1 block text-[11px] text-slate-400">
            Saved as the report classification and shown in Disaster Operations.
          </span>
        </label>

        <label>
          <span className="text-xs font-semibold text-slate-700">Severity</span>
          <select
            id={fieldId('severity')}
            disabled={readOnly}
            value={value.severity}
            onChange={(event) => onChange({ severity: event.target.value })}
            className={FIELD_CLASS}
          >
            {SEVERITY_LEVELS.map((level) => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
          <span className="mt-1 block">
            <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${SEVERITY_STYLES[value.severity] || SEVERITY_STYLES.MODERATE}`}>
              {value.severity}
            </span>
          </span>
        </label>

        <label>
          <span className="text-xs font-semibold text-slate-700">Hazard type</span>
          <select
            id={fieldId('hazard')}
            disabled={readOnly}
            value={value.hazardType}
            onChange={(event) => onChange({ hazardType: event.target.value })}
            className={FIELD_CLASS}
          >
            {HAZARD_TYPES.map((hazard) => (
              <option key={hazard} value={hazard}>{hazard}</option>
            ))}
          </select>
        </label>

        <label className="sm:col-span-2">
          <span className="text-xs font-semibold text-slate-700">Primary affected barangay</span>
          <select
            id={fieldId('location')}
            disabled={readOnly}
            value={value.location}
            onChange={(event) => onChange({ location: event.target.value })}
            className={FIELD_CLASS}
          >
            <option value="">Not specified</option>
            {value.location && !BUTUAN_BARANGAYS.includes(value.location) && (
              <option value={value.location}>{value.location}</option>
            )}
            {BUTUAN_BARANGAYS.map((barangay) => (
              <option key={barangay} value={barangay}>{barangay}</option>
            ))}
          </select>
        </label>

        <label className="sm:col-span-2 lg:col-span-3">
          <span className="text-xs font-semibold text-slate-700">Situation overview</span>
          <textarea
            id={fieldId('summary')}
            rows={4}
            disabled={readOnly}
            placeholder="Narrate the current situation relative to this incident. This text appears in the report preview."
            value={value.summary}
            onChange={(event) => onChange({ summary: event.target.value })}
            className={FIELD_CLASS}
          />
        </label>
      </div>

      <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 sm:px-5">
        Classification: <strong className="text-slate-700">{reportTypeLabel(value.reportType)}</strong>
        {' · '}Severity <strong className="text-slate-700">{value.severity}</strong>
        {' · '}Hazard <strong className="text-slate-700">{value.hazardType}</strong>
      </div>
    </section>
  );
}
