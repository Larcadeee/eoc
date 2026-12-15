import { Link } from 'react-router-dom';

const ACCENTS = {
  blue: 'bg-blue-50 text-blue-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  purple: 'bg-purple-50 text-purple-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
  slate: 'bg-slate-100 text-slate-600'
};

const ICONS = {
  reports: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />,
  activity: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M3 12h4l2.5-7 4 14 2.5-7H21" />,
  clock: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />,
  check: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />,
  refresh: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
};

function Icon({ name }) {
  return (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name] || ICONS.reports}
    </svg>
  );
}

export default function KpiCard({ label, value, hint, icon = 'reports', accent = 'blue', href, onClick, active = false }) {
  const interactive = Boolean(href || onClick);
  const className = `floating-card group flex w-full flex-col border bg-white text-left shadow-sm transition-all ${
    active ? 'border-blue-300 ring-2 ring-blue-100' : 'border-slate-200'
  } ${interactive ? 'hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md' : ''}`;

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${ACCENTS[accent] || ACCENTS.blue}`}>
          <Icon name={icon} />
        </span>
        {interactive && (
          <svg className="h-4 w-4 text-slate-300 transition-colors group-hover:text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 17L17 7M9 7h8v8" />
          </svg>
        )}
      </div>
      <p className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
        {Number(value || 0).toLocaleString()}
      </p>
      <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      {hint && <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{hint}</p>}
    </>
  );

  if (href) {
    return <Link to={href} className={className}>{content}</Link>;
  }
  if (onClick) {
    return <button type="button" onClick={onClick} className={className}>{content}</button>;
  }
  return <div className={className}>{content}</div>;
}
