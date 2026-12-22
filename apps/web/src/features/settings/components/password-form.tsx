import { useState, type SubmitEvent } from 'react';
import { PASSWORD_MIN_LENGTH, changePasswordSchema } from '@url-shortener/shared';
import { FormField } from '../../../components/form-field';
import { describeApiFailure } from '../../../lib/api-failure';
import { fieldErrorsFromIssues, type FieldErrors } from '../../../lib/form-errors';
import { useChangePassword } from '../hooks/use-change-password';
import { FormStatus, PRIMARY_BUTTON_CLASS } from './settings-section';

export function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const changePassword = useChangePassword();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);

    const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword });
    const errors: FieldErrors = parsed.success ? {} : fieldErrorsFromIssues(parsed.error.issues);
    if (newPassword !== confirmation) errors.confirmation = 'The passwords do not match';
    if (!parsed.success || errors.confirmation !== undefined) {
      setFieldErrors(errors);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    changePassword.mutate(parsed.data, {
      onSuccess: () => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmation('');
        setStatus('Password changed. Your other devices have been signed out.');
      },
      onError: (error) => {
        const failure = describeApiFailure(error);
        setFieldErrors(failure.fieldErrors);
        setFormError(failure.formError);
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Change password" className="space-y-4">
      <FormField
        label="Current password"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={setCurrentPassword}
        error={fieldErrors.currentPassword}
      />
      <FormField
        label="New password"
        type="password"
        autoComplete="new-password"
        value={newPassword}
        onChange={setNewPassword}
        error={fieldErrors.newPassword}
        hint={`At least ${String(PASSWORD_MIN_LENGTH)} characters.`}
      />
      <FormField
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        value={confirmation}
        onChange={setConfirmation}
        error={fieldErrors.confirmation}
      />
      {formError !== null && (
        <p role="alert" className="text-sm text-red-700">
          {formError}
        </p>
      )}
      <FormStatus message={status} />
      <button type="submit" disabled={changePassword.isPending} className={PRIMARY_BUTTON_CLASS}>
        {changePassword.isPending ? 'Changing…' : 'Change password'}
      </button>
    </form>
  );
}
