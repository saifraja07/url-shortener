import { useUrlSummary } from '../hooks/use-url-summary';

const CARDS = [
  { key: 'totalLinks', label: 'Total links' },
  { key: 'totalClicks', label: 'Total clicks' },
  { key: 'activeLinks', label: 'Active' },
  { key: 'disabledLinks', label: 'Disabled' },
  { key: 'expiredLinks', label: 'Expired' },
] as const;

export function LinkSummaryCards() {
  const summary = useUrlSummary();

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label="Link summary">
      {CARDS.map(({ key, label }) => (
        <div key={key} className="rounded-2xl border border-stone-200 bg-white p-4">
          <dt className="text-sm text-stone-600">{label}</dt>
          <dd className="mt-1 text-2xl font-bold tracking-tight">
            {summary.isSuccess ? summary.data[key] : '–'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
