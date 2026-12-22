import type { BreakdownItem } from '@url-shortener/shared';

interface BreakdownCardProps {
  title: string;
  items: BreakdownItem[];
  /** Shown for clicks whose value was not known (e.g. "Direct" for referrers). */
  unknownLabel: string;
  /** Share is relative to all clicks in the selected range. */
  totalClicks: number;
  formatLabel?: (label: string) => string;
}

export function BreakdownCard({
  title,
  items,
  unknownLabel,
  totalClicks,
  formatLabel,
}: BreakdownCardProps) {
  return (
    <section aria-label={title} className="rounded-2xl border border-stone-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-stone-900">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-stone-500">No data yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => {
            const share = totalClicks > 0 ? Math.round((item.clicks / totalClicks) * 100) : 0;
            const label =
              item.label === null ? unknownLabel : (formatLabel?.(item.label) ?? item.label);
            return (
              <li key={item.label ?? '(unknown)'}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-stone-800" title={label}>
                    {label}
                  </span>
                  <span className="shrink-0 text-stone-600">
                    {item.clicks} <span className="text-xs text-stone-500">({share}%)</span>
                  </span>
                </div>
                <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-stone-100">
                  <div
                    className="h-1.5 rounded-full bg-teal-600"
                    style={{ width: `${String(share)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
