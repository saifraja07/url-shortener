import { useState } from 'react';
import { DEFAULT_ANALYTICS_RANGE_DAYS } from '@url-shortener/shared';
import { formatCountry } from '../../../lib/format-label';
import { ACTION_BUTTON_CLASS } from '../../manage-urls/components/link-action-styles';
import { useUrlAnalytics } from '../hooks/use-url-analytics';
import { BreakdownCard } from './breakdown-card';
import { DailyClicksChart } from './daily-clicks-chart';
import { RangeSelector } from './range-selector';

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function LinkAnalyticsPanel({ urlId }: { urlId: string }) {
  const [days, setDays] = useState<number>(DEFAULT_ANALYTICS_RANGE_DAYS);
  const analytics = useUrlAnalytics(urlId, days);

  if (analytics.isPending) {
    return (
      <p role="status" className="py-8 text-center text-sm text-stone-500">
        Loading statistics…
      </p>
    );
  }
  if (analytics.isError) {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-3 py-6 text-sm text-red-700"
      >
        <span>We couldn&rsquo;t load the statistics.</span>
        <button
          type="button"
          onClick={() => void analytics.refetch()}
          className={ACTION_BUTTON_CLASS}
        >
          Try again
        </button>
      </div>
    );
  }

  const data = analytics.data;
  const hasNeverBeenClicked = data.totalClicks === 0;

  return (
    <div className="space-y-6" aria-busy={analytics.isPlaceholderData}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Statistics</h2>
        <RangeSelector days={days} onChange={setDays} />
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <dt className="text-sm text-stone-600">Total clicks</dt>
          <dd className="mt-1 text-2xl font-bold tracking-tight">{data.totalClicks}</dd>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <dt className="text-sm text-stone-600">Last {data.range.days} days</dt>
          <dd className="mt-1 text-2xl font-bold tracking-tight">{data.clicksInRange}</dd>
        </div>
      </dl>

      {hasNeverBeenClicked ? (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-stone-600">
          No clicks yet. Share your link and the numbers will appear here.
        </p>
      ) : (
        <>
          <section
            aria-label="Clicks over time"
            className="rounded-2xl border border-stone-200 bg-white p-5"
          >
            <DailyClicksChart daily={data.daily} />
            {data.clicksInRange === 0 && (
              <p className="mt-3 text-sm text-stone-500">
                No clicks in the last {data.range.days} days.
              </p>
            )}
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <BreakdownCard
              title="Devices"
              items={data.devices}
              unknownLabel="Unknown"
              totalClicks={data.clicksInRange}
              formatLabel={capitalize}
            />
            <BreakdownCard
              title="Referrers"
              items={data.referrers}
              unknownLabel="Direct or unknown"
              totalClicks={data.clicksInRange}
            />
            <BreakdownCard
              title="Browsers"
              items={data.browsers}
              unknownLabel="Unknown"
              totalClicks={data.clicksInRange}
            />
            <BreakdownCard
              title="Operating systems"
              items={data.operatingSystems}
              unknownLabel="Unknown"
              totalClicks={data.clicksInRange}
            />
            <BreakdownCard
              title="Countries"
              items={data.countries}
              unknownLabel="Unknown"
              totalClicks={data.clicksInRange}
              formatLabel={formatCountry}
            />
          </div>
        </>
      )}

      <p className="text-xs text-stone-500">
        Counts are approximate. Crawlers and link previews are excluded, and in rare cases a click
        may not be recorded. Days are in UTC. We don&rsquo;t store IP addresses.
      </p>
    </div>
  );
}
