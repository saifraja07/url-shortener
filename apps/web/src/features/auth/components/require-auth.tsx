import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { AppLayout } from '../../../layouts/app-layout';
import { useCurrentUser } from '../hooks/use-current-user';

/** Renders its children only for signed-in users; everyone else is sent to the login page. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const currentUser = useCurrentUser();

  if (currentUser.isPending) {
    return (
      <AppLayout>
        <p role="status" className="py-16 text-center text-sm text-stone-500">
          Loading…
        </p>
      </AppLayout>
    );
  }
  if (!currentUser.data) return <Navigate to="/login" replace />;

  return children;
}
