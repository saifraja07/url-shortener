import { Link, Navigate } from 'react-router-dom';
import { AUTH_LINK_CLASS, AuthCard } from '../features/auth/components/auth-card';
import { LoginForm } from '../features/auth/components/login-form';
import { useCurrentUser } from '../features/auth/hooks/use-current-user';
import { AppLayout } from '../layouts/app-layout';

export function LoginPage() {
  const currentUser = useCurrentUser();
  if (currentUser.data) return <Navigate to="/" replace />;

  return (
    <AppLayout>
      <AuthCard
        title="Welcome back"
        subtitle="Log in to see all your links."
        footer={
          <>
            New here?{' '}
            <Link to="/register" className={AUTH_LINK_CLASS}>
              Create an account
            </Link>
          </>
        }
      >
        <LoginForm />
      </AuthCard>
    </AppLayout>
  );
}
