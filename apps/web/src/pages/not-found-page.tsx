import { Link } from 'react-router-dom';
import { AUTH_LINK_CLASS } from '../features/auth/components/auth-card';
import { AppLayout } from '../layouts/app-layout';

export function NotFoundPage() {
  return (
    <AppLayout>
      <div className="space-y-3 pt-16 text-center">
        <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
        <Link to="/" className={AUTH_LINK_CLASS}>
          Back to the home page
        </Link>
      </div>
    </AppLayout>
  );
}
