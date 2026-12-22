import { useState, type SubmitEvent } from 'react';
import { PASSWORD_MIN_LENGTH, registerSchema } from '@url-shortener/shared';
import { fieldErrorsFromIssues, type FieldErrors } from '../../../lib/form-errors';
import { useCompleteAuthentication } from '../hooks/use-complete-authentication';
import { useRegister } from '../hooks/use-register';
import { describeAuthFailure } from '../lib/auth-failure';
import { AUTH_SUBMIT_CLASS } from './auth-card';
import { FormField } from '../../../components/form-field';

export function RegisterForm() {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const register = useRegister();
  const completeAuthentication = useCompleteAuthentication();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    // The same shared schema the API enforces, so both sides agree on what is valid.
    const parsed = registerSchema.safeParse({
      email,
      password,
      displayName: displayName.trim() === '' ? undefined : displayName,
    });
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromIssues(parsed.error.issues));
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    register.mutate(parsed.data, {
      onSuccess: completeAuthentication,
      onError: (error) => {
        const failure = describeAuthFailure(error);
        setFieldErrors(failure.fieldErrors);
        setFormError(failure.formError);
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
      <FormField
        label="Password"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        error={fieldErrors.password}
        hint={`At least ${String(PASSWORD_MIN_LENGTH)} characters.`}
      />
      {formError !== null && (
        <p role="alert" className="text-sm text-red-700">
          {formError}
        </p>
      )}
      <button type="submit" disabled={register.isPending} className={AUTH_SUBMIT_CLASS}>
        {register.isPending ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  );
}
