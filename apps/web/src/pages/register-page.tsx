import { Link, Navigate } from 'react-router-dom';
import { AUTH_LINK_CLASS, AuthCard } from '../features/auth/components/auth-card';
import { RegisterForm } from '../features/auth/components/register-form';
import { useCurrentUser } from '../features/auth/hooks/use-current-user';
import { AppLayout } from '../layouts/app-layout';

export function RegisterPage() {
  const currentUser = useCurrentUser();
  if (currentUser.data) return <Navigate to="/" replace />;

  return (
    <AppLayout>
      <AuthCard
        title="Create your account"
        subtitle="Links you made as a guest are added to your account automatically."
        footer={
          <>
            Already have an account?{' '}
            <Link to="/login" className={AUTH_LINK_CLASS}>
              Log in
            </Link>
          </>
        }
      >
        <RegisterForm />
      </AuthCard>
    </AppLayout>
  );
}
