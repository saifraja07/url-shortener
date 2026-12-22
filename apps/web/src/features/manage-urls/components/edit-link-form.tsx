import { useState, type SubmitEvent } from 'react';
import { updateUrlSchema, type UrlResource } from '@url-shortener/shared';
import { FormField } from '../../../components/form-field';
import { describeApiFailure } from '../../../lib/api-failure';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../../../lib/date-time-local';
import { fieldErrorsFromIssues, type FieldErrors } from '../../../lib/form-errors';
import { normalizeUrlInput } from '../../../lib/normalize-url-input';
import { useUpdateUrl } from '../hooks/use-update-url';
import { ACTION_BUTTON_CLASS } from './link-action-styles';

interface EditLinkFormProps {
  url: UrlResource;
  onClose: () => void;
}

export function EditLinkForm({ url, onClose }: EditLinkFormProps) {
  const initialExpiry = toDateTimeLocalValue(url.expiresAt);
  const [destination, setDestination] = useState(url.originalUrl);
  const [expiry, setExpiry] = useState(initialExpiry);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const updateUrl = useUpdateUrl();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedDestination = normalizeUrlInput(destination);
    // Only send what actually changed.
    const changes = {
      ...(normalizedDestination !== url.originalUrl && { originalUrl: normalizedDestination }),
      ...(expiry !== initialExpiry && {
        expiresAt: expiry === '' ? null : fromDateTimeLocalValue(expiry),
      }),
    };
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }

    const parsed = updateUrlSchema.safeParse(changes);
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromIssues(parsed.error.issues));
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    updateUrl.mutate(
      { id: url.id, input: parsed.data },
      {
        onSuccess: onClose,
        onError: (error) => {
          const failure = describeApiFailure(error);
          setFieldErrors(failure.fieldErrors);
          setFormError(failure.formError);
        },
      },
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={`Edit link ${url.shortCode}`}
      className="mt-4 space-y-4 rounded-xl border border-stone-200 bg-stone-50 p-4"
    >
      <FormField
        label="Destination URL"
        type="url"
        autoComplete="off"
        value={destination}
        onChange={setDestination}
        error={fieldErrors.originalUrl}
      />
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <FormField
            label="Expires at (optional)"
            type="datetime-local"
            autoComplete="off"
            value={expiry}
            onChange={setExpiry}
            error={fieldErrors.expiresAt}
          />
        </div>
        {expiry !== '' && (
          <button
            type="button"
            onClick={() => {
              setExpiry('');
            }}
            className={ACTION_BUTTON_CLASS}
          >
            Remove expiry
          </button>
        )}
      </div>
      {formError !== null && (
        <p role="alert" className="text-sm text-red-700">
          {formError}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={updateUrl.isPending}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-70"
        >
          {updateUrl.isPending ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" onClick={onClose} className={ACTION_BUTTON_CLASS}>
          Cancel
        </button>
      </div>
    </form>
  );
}
