import type { DailyClicks } from '@url-shortener/shared';
import { formatUtcDay } from '../../../lib/format-label';

const MIN_VISIBLE_BAR_PERCENT = 4;

/**
 * A dependency-free bar chart. The bars are decorative (aria-hidden); the same numbers are
 * available to screen readers as a table, and the figure carries a text summary.
 */
export function DailyClicksChart({ daily }: { daily: DailyClicks[] }) {
  const peak = Math.max(0, ...daily.map((day) => day.clicks));
  const first = daily[0];
  const last = daily.at(-1);
  const summary =
    first && last
      ? `Clicks per day, ${formatUtcDay(first.date)} to ${formatUtcDay(last.date)}. Busiest day: ${String(peak)} ${peak === 1 ? 'click' : 'clicks'}.`
      : 'Clicks per day';

  return (
    <figure aria-label="Clicks per day" className="space-y-2">
      <div aria-hidden="true" className="flex h-40 items-end gap-0.5">
        {daily.map((day) => (
          <div
            key={day.date}
            title={`${formatUtcDay(day.date)}: ${String(day.clicks)} ${day.clicks === 1 ? 'click' : 'clicks'}`}
            className={
              day.clicks > 0 ? 'flex-1 rounded-t bg-teal-600' : 'flex-1 rounded-t bg-stone-200'
            }
            style={{
              height: `${String(day.clicks > 0 ? Math.max((day.clicks / peak) * 100, MIN_VISIBLE_BAR_PERCENT) : 2)}%`,
            }}
          />
        ))}
      </div>
      <figcaption className="flex justify-between text-xs text-stone-500">
        <span>{first ? formatUtcDay(first.date) : ''}</span>
        <span>{last ? formatUtcDay(last.date) : ''}</span>
      </figcaption>
      <p className="sr-only">{summary}</p>
      <table className="sr-only">
        <caption>Clicks per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Clicks</th>
          </tr>
        </thead>
        <tbody>
          {daily.map((day) => (
            <tr key={day.date}>
              <th scope="row">{formatUtcDay(day.date)}</th>
              <td>{day.clicks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
