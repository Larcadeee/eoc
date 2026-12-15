import { useId, useMemo, useState } from 'react';

const WIDTH = 640;
const HEIGHT = 260;
const PAD = { top: 18, right: 18, bottom: 38, left: 40 };

function niceCeil(value) {
  if (value <= 1) return 1;
  if (value <= 5) return 5;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const normalized = value / power;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * power;
}

export default function TrendChart({
  data = [],
  color = '#2563eb',
  valueLabel = 'reports',
  emptyLabel = 'No reports in this period.'
}) {
  const gradientId = useId().replace(/:/g, '');
  const [activeIndex, setActiveIndex] = useState(null);

  const chartWidth = WIDTH - PAD.left - PAD.right;
  const chartHeight = HEIGHT - PAD.top - PAD.bottom;
  const maxValue = Math.max(1, ...data.map((item) => item.value));
  const yMax = niceCeil(maxValue);
  const total = data.reduce((sum, item) => sum + item.value, 0);

  const x = (index) => (
    data.length <= 1
      ? PAD.left + chartWidth / 2
      : PAD.left + (index / (data.length - 1)) * chartWidth
  );
  const y = (value) => PAD.top + chartHeight - (value / yMax) * chartHeight;

  const linePath = data.map((item, index) => `${index === 0 ? 'M' : 'L'} ${x(index)} ${y(item.value)}`).join(' ');
  const areaPath = data.length
    ? `${linePath} L ${x(data.length - 1)} ${PAD.top + chartHeight} L ${x(0)} ${PAD.top + chartHeight} Z`
    : '';

  const ticks = useMemo(() => {
    if (yMax <= 1) return [0, 1];
    const middle = Math.round(yMax / 2);
    return [...new Set([0, middle, yMax])].sort((a, b) => a - b);
  }, [yMax]);

  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-slate-400">
        {emptyLabel}
      </div>
    );
  }

  const labelStep = Math.max(1, Math.ceil(data.length / 7));
  const active = activeIndex != null && activeIndex < data.length ? data[activeIndex] : null;
  const tooltipLeft = active ? Math.min(88, Math.max(12, (x(activeIndex) / WIDTH) * 100)) : 0;
  const tooltipTop = active ? (y(active.value) / HEIGHT) * 100 : 0;
  const bandWidth = chartWidth / data.length;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-64 w-full overflow-visible"
        role="img"
        aria-label={`Reports over time. ${total} ${valueLabel} in the selected period.`}
        onMouseLeave={() => setActiveIndex(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="#e2e8f0"
              strokeDasharray={tick === 0 ? undefined : '4 4'}
            />
            <text x={PAD.left - 10} y={y(tick) + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
              {tick}
            </text>
          </g>
        ))}

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {data.map((item, index) => (
          <rect
            key={`band-${index}`}
            x={PAD.left + index * bandWidth}
            y={PAD.top}
            width={bandWidth}
            height={chartHeight}
            fill="transparent"
            onMouseEnter={() => setActiveIndex(index)}
            aria-label={`${item.fullLabel}: ${item.value} ${valueLabel}`}
          />
        ))}

        {data.map((item, index) => {
          const isActive = index === activeIndex;
          if (data.length > 31 && !isActive) return null;
          return (
            <circle
              key={`point-${index}`}
              cx={x(index)}
              cy={y(item.value)}
              r={isActive ? 5 : 3}
              fill="#fff"
              stroke={color}
              strokeWidth="2"
            />
          );
        })}

        {data.map((item, index) => {
          if (index % labelStep !== 0 && index !== data.length - 1) return null;
          return (
            <text
              key={`label-${index}`}
              x={x(index)}
              y={HEIGHT - 12}
              textAnchor="middle"
              className="fill-slate-400 text-[10px]"
            >
              {item.label}
            </text>
          );
        })}
      </svg>

      {active && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg"
          style={{ left: `${tooltipLeft}%`, top: `${Math.max(16, tooltipTop)}%` }}
        >
          <p className="text-xs font-bold text-slate-900">{active.value} {valueLabel}</p>
          <p className="text-[10px] text-slate-500">{active.fullLabel}</p>
        </div>
      )}

      {total === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-slate-400 shadow-sm">
            {emptyLabel}
          </span>
        </div>
      )}
    </div>
  );
}
