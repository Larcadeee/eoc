import { useId, useMemo, useState } from 'react';

const SIZE = 200;
const RADIUS = 70;
const STROKE = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function DonutChart({
  data = [],
  centerLabel = 'Total',
  valueLabel = 'reports',
  onSelect,
  emptyLabel = 'No data yet.'
}) {
  const [activeKey, setActiveKey] = useState(null);
  const titleId = useId().replace(/:/g, '');
  const total = useMemo(() => data.reduce((sum, item) => sum + item.value, 0), [data]);
  const active = data.find((item) => item.key === activeKey) || null;

  const segments = useMemo(() => {
    if (total <= 0) return [];
    const positive = data.filter((item) => item.value > 0);
    return positive.map((item, index) => {
      const length = (item.value / total) * CIRCUMFERENCE;
      const gap = Math.min(2, length * 0.25);
      const offset = positive
        .slice(0, index)
        .reduce((sum, previous) => sum + (previous.value / total) * CIRCUMFERENCE, 0);
      return {
        ...item,
        dash: Math.min(length, Math.max(0.5, length - gap)),
        offset
      };
    });
  }, [data, total]);

  const centerTitle = active ? active.label : centerLabel;
  const centerValue = active ? active.value : total;
  const centerPercent = active && total > 0 ? Math.round((active.value / total) * 100) : null;

  return (
    <div>
      <div className="relative mx-auto h-48 w-48">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="h-full w-full -rotate-90"
          role="img"
          aria-labelledby={titleId}
        >
          <title id={titleId}>{`Report distribution by ${centerLabel.toLowerCase()}`}</title>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="#f1f5f9" strokeWidth={STROKE} />
          {segments.map((segment) => {
            const isActive = segment.key === activeKey;
            return (
              <circle
                key={segment.key}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke={segment.color}
                strokeWidth={isActive ? STROKE + 4 : STROKE}
                strokeDasharray={`${segment.dash} ${CIRCUMFERENCE - segment.dash}`}
                strokeDashoffset={-segment.offset}
                strokeLinecap="butt"
                className={`transition-all duration-200 ${onSelect ? 'cursor-pointer' : ''}`}
                opacity={activeKey && !isActive ? 0.55 : 1}
                onMouseEnter={() => setActiveKey(segment.key)}
                onMouseLeave={() => setActiveKey(null)}
                onClick={() => onSelect?.(segment.key)}
              >
                <title>{`${segment.label}: ${segment.value} ${valueLabel}`}</title>
              </circle>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{centerTitle}</span>
          <span className="text-2xl font-extrabold text-slate-900">{centerValue.toLocaleString()}</span>
          {centerPercent != null && (
            <span className="text-[11px] font-semibold text-slate-500">{centerPercent}% of reports</span>
          )}
          {centerPercent == null && total === 0 && (
            <span className="text-[11px] text-slate-400">{emptyLabel}</span>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-1.5">
        {data.map((item) => {
          const percent = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return (
            <button
              key={item.key}
              type="button"
              onMouseEnter={() => setActiveKey(item.key)}
              onMouseLeave={() => setActiveKey(null)}
              onClick={() => onSelect?.(item.key)}
              aria-label={`Filter reports by ${item.label}: ${item.value}`}
              className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                activeKey === item.key ? 'bg-slate-50' : 'hover:bg-slate-50'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="truncate text-[11px] font-semibold text-slate-600">{item.label}</span>
              </span>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">
                {item.value} <span className="text-slate-400">({percent}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
