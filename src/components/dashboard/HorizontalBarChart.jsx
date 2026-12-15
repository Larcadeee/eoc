export default function HorizontalBarChart({
  data = [],
  onSelect,
  valueLabel = 'reports',
  emptyLabel = 'No data yet.'
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(1, ...data.map((item) => item.value));

  if (!data.length) {
    return <p className="py-8 text-center text-xs text-slate-400">{emptyLabel}</p>;
  }

  return (
    <div className="space-y-3">
      {data.map((item) => {
        const value = Number(item.value || 0);
        const percent = total > 0 ? Math.round((value / total) * 100) : 0;
        const width = (value / max) * 100;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect?.(item.key)}
            title={`${item.label}: ${item.value} ${valueLabel} (${percent}%)`}
            aria-label={`Filter reports by ${item.label}: ${item.value}`}
            className="group block w-full rounded-lg text-left transition-colors hover:bg-slate-50"
          >
            <div className="flex items-center justify-between gap-2 px-1 text-[11px]">
              <span className="truncate font-semibold text-slate-600 group-hover:text-slate-900">{item.label}</span>
              <span className="shrink-0 font-mono text-slate-500">
                {Number(item.value || 0).toLocaleString()}{' '}
                <span className="text-slate-400">({percent}%)</span>
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-all duration-300 group-hover:brightness-95"
                style={{ width: `${width}%`, backgroundColor: item.color }}
              />
            </div>
          </button>
        );
      })}
      {total === 0 && <p className="pt-1 text-center text-xs text-slate-400">{emptyLabel}</p>}
    </div>
  );
}
