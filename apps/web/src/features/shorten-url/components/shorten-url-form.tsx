import { useId, useState, type ChangeEvent, type SubmitEvent } from 'react';
import { createUrlSchema, type UrlResource } from '@url-shortener/shared';
import { getApiErrorMessage } from '../../../lib/api-error-message';
import { normalizeUrlInput } from '../../../lib/normalize-url-input';
import { useCreateShortUrl } from '../hooks/use-create-short-url';
import { ShortLinkResult } from './short-link-result';

export function ShortenUrlForm() {
  const inputId = useId();
  const errorId = useId();
  const [value, setValue] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<UrlResource | null>(null);
  const createUrl = useCreateShortUrl();

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setValue(event.target.value);
    setErrorMessage(null);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    // Same shared schema the API enforces, so the browser and server agree on what is valid.
    const parsed = createUrlSchema.safeParse({ originalUrl: normalizeUrlInput(value) });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Enter a valid URL');
      return;
    }

    setErrorMessage(null);
    const submittedValue = value;
    createUrl.mutate(parsed.data, {
      onSuccess: ({ data }) => {
        setCreatedUrl(data);
        // Clear only what was submitted: the user may already be typing the next link.
        setValue((current) => (current === submittedValue ? '' : current));
      },
      onError: (error) => {
        setErrorMessage(getApiErrorMessage(error));
      },
    });
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm"
      >
        <label htmlFor={inputId} className="sr-only">
          Long URL to shorten
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id={inputId}
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Paste your long link here"
            value={value}
            onChange={handleChange}
            aria-invalid={errorMessage !== null}
            aria-describedby={errorMessage === null ? undefined : errorId}
            className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 aria-invalid:border-red-500"
          />
          <button
            type="submit"
            disabled={createUrl.isPending}
            className="rounded-xl bg-teal-700 px-6 py-3 text-base font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-70"
          >
            {createUrl.isPending ? 'Shortening…' : 'Shorten'}
          </button>
        </div>
        {errorMessage !== null && (
          <p id={errorId} role="alert" className="mt-3 px-1 text-sm text-red-700">
            {errorMessage}
          </p>
        )}
      </form>

      {createdUrl !== null && <ShortLinkResult url={createdUrl} />}
    </div>
  );
}
