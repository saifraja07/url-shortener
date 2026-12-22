import { useState, type SubmitEvent } from 'react';
import { updateProfileSchema, type AuthUser } from '@url-shortener/shared';
import { FormField } from '../../../components/form-field';
import { fieldErrorsFromIssues, type FieldErrors } from '../../../lib/form-errors';
import { describeAuthFailure } from '../../auth/lib/auth-failure';
import { useUpdateProfile } from '../hooks/use-update-profile';
import { FormStatus, PRIMARY_BUTTON_CLASS } from './settings-section';

export function ProfileForm({ user }: { user: AuthUser }) {
  const [displayName, setDisplayName] = useState(user.displayName ?? '');
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const updateProfile = useUpdateProfile();

  const normalizedEmail = email.trim().toLowerCase();
  const isEmailChanging = normalizedEmail !== user.email;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);

    const trimmedName = displayName.trim();
    const changes = {
      ...(trimmedName !== (user.displayName ?? '') && {
        displayName: trimmedName === '' ? null : trimmedName,
      }),
      ...(isEmailChanging && { email, currentPassword }),
    };
    if (Object.keys(changes).length === 0) {
      setFieldErrors({});
      setFormError(null);
      setStatus('No changes to save.');
      return;
    }

    const parsed = updateProfileSchema.safeParse(changes);
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromIssues(parsed.error.issues));
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    updateProfile.mutate(parsed.data, {
      onSuccess: () => {
        setCurrentPassword('');
        setStatus('Profile saved.');
      },
      onError: (error) => {
        const failure = describeAuthFailure(error);
        setFieldErrors(failure.fieldErrors);
        setFormError(failure.formError);
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Profile" className="space-y-4">
      <FormField
        label="Name (optional)"
        type="text"
        autoComplete="name"
        value={displayName}
        onChange={setDisplayName}
        error={fieldErrors.displayName}
      />
      <FormField
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
        error={fieldErrors.email}
      />
      {isEmailChanging && (
        <FormField
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={setCurrentPassword}
          error={fieldErrors.currentPassword}
          hint="Required to change your email."
        />
      )}
      {formError !== null && (
        <p role="alert" className="text-sm text-red-700">
          {formError}
        </p>
      )}
      <FormStatus message={status} />
      <button type="submit" disabled={updateProfile.isPending} className={PRIMARY_BUTTON_CLASS}>
        {updateProfile.isPending ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  );
}
