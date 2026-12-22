import type { UrlStatus } from '@url-shortener/shared';

const LABELS: Record<UrlStatus, string> = {
  active: 'Active',
  disabled: 'Disabled',
  expired: 'Expired',
};

const STYLES: Record<UrlStatus, string> = {
  active: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  disabled: 'bg-stone-100 text-stone-700 ring-stone-300',
  expired: 'bg-amber-50 text-amber-800 ring-amber-200',
};

/** The label carries the meaning; colour only reinforces it. */
export function StatusBadge({ status }: { status: UrlStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STYLES[status]}`}
    >
      {LABELS[status]}
    </span>
  );
}
