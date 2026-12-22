import { useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteAccountSchema } from '@url-shortener/shared';
import { FormField } from '../../../components/form-field';
import { describeApiFailure } from '../../../lib/api-failure';
import { fieldErrorsFromIssues, type FieldErrors } from '../../../lib/form-errors';
import { ACTION_BUTTON_CLASS } from '../../manage-urls/components/link-action-styles';
import { useDeleteAccount } from '../hooks/use-delete-account';

export function DeleteAccountSection() {
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const deleteAccount = useDeleteAccount();
  const navigate = useNavigate();

  function close() {
    setIsOpen(false);
    setPassword('');
    setUnderstood(false);
    setFieldErrors({});
    setFormError(null);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = deleteAccountSchema.safeParse({ password });
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromIssues(parsed.error.issues));
      return;
    }

    setFieldErrors({});
    setFormError(null);
    deleteAccount.mutate(parsed.data, {
      onSuccess: () => {
        void navigate('/', { replace: true });
      },
      onError: (error) => {
        const failure = describeApiFailure(error);
        setFieldErrors(failure.fieldErrors);
        setFormError(failure.formError);
      },
    });
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
        }}
        className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        Delete account…
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Delete account" className="space-y-4">
      <p className="text-sm text-stone-700">
        This permanently deletes your account, every link you created and all of their statistics.
        Short links you have shared will stop working immediately. This cannot be undone.
      </p>
      <FormField
        label="Confirm with your password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        error={fieldErrors.password}
      />
      <label className="flex items-start gap-2 text-sm text-stone-800">
        <input
          type="checkbox"
          checked={understood}
          onChange={(event) => {
            setUnderstood(event.target.checked);
          }}
          className="mt-0.5 size-4 accent-red-700"
        />
        I understand that my links and statistics will be permanently deleted.
      </label>
      {formError !== null && (
        <p role="alert" className="text-sm text-red-700">
          {formError}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!understood || deleteAccount.isPending}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {deleteAccount.isPending ? 'Deleting…' : 'Delete my account permanently'}
        </button>
        <button type="button" onClick={close} className={ACTION_BUTTON_CLASS}>
          Cancel
        </button>
      </div>
    </form>
  );
}
