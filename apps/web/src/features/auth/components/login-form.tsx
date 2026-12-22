import { useState, type SubmitEvent } from 'react';
import { loginSchema } from '@url-shortener/shared';
import { fieldErrorsFromIssues, type FieldErrors } from '../../../lib/form-errors';
import { useCompleteAuthentication } from '../hooks/use-complete-authentication';
import { useLogin } from '../hooks/use-login';
import { describeAuthFailure } from '../lib/auth-failure';
import { AUTH_SUBMIT_CLASS } from './auth-card';
import { FormField } from '../../../components/form-field';

export function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const login = useLogin();
  const completeAuthentication = useCompleteAuthentication();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromIssues(parsed.error.issues));
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    login.mutate(parsed.data, {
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
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        error={fieldErrors.password}
      />
      {formError !== null && (
        <p role="alert" className="text-sm text-red-700">
          {formError}
        </p>
      )}
      <button type="submit" disabled={login.isPending} className={AUTH_SUBMIT_CLASS}>
        {login.isPending ? 'Signing in…' : 'Log in'}
      </button>
    </form>
  );
}
