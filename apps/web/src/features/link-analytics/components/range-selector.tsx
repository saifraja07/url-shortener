import { ANALYTICS_RANGE_DAYS } from '@url-shortener/shared';

interface RangeSelectorProps {
  days: number;
  onChange: (days: number) => void;
}

export function RangeSelector({ days, onChange }: RangeSelectorProps) {
  return (
    <div
      role="group"
      aria-label="Time range"
      className="inline-flex rounded-xl border border-stone-300 bg-white p-1"
    >
      {ANALYTICS_RANGE_DAYS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === days}
          onClick={() => {
            onChange(option);
          }}
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 aria-pressed:bg-teal-700 aria-pressed:text-white"
        >
          {option} days
        </button>
      ))}
    </div>
  );
}
