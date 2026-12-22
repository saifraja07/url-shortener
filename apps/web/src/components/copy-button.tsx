import { useCopyToClipboard } from '../hooks/use-copy-to-clipboard';

const LABELS = { idle: 'Copy', copied: 'Copied', failed: 'Copy failed' } as const;

export function CopyButton({ text, label }: { text: string; label: string }) {
  const { status, copy } = useCopyToClipboard();

  return (
    <>
      <button
        type="button"
        onClick={() => void copy(text)}
        aria-label={`${LABELS[status]} ${label}`}
        className="shrink-0 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 transition hover:border-stone-400 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        {LABELS[status]}
      </button>
      <span role="status" className="sr-only">
        {status === 'copied' && 'Link copied to clipboard'}
        {status === 'failed' && 'Could not copy the link'}
      </span>
    </>
  );
}
