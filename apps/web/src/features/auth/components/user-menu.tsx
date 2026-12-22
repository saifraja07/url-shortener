import { Link } from 'react-router-dom';
import { useCurrentUser } from '../hooks/use-current-user';
import { useLogout } from '../hooks/use-logout';
import { AUTH_LINK_CLASS } from './auth-card';

export function UserMenu() {
  const currentUser = useCurrentUser();
  const logout = useLogout();

  // Avoid flashing "Log in" at someone who is already signed in.
  if (currentUser.isPending) return null;

  const user = currentUser.data;
  if (!user) {
    return (
      <nav aria-label="Account" className="flex items-center gap-4 text-sm">
        <Link to="/login" className={AUTH_LINK_CLASS}>
          Log in
        </Link>
        <Link
          to="/register"
          className="rounded-lg bg-teal-700 px-3 py-1.5 font-medium text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Sign up
        </Link>
      </nav>
    );
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <Link to="/dashboard" className={AUTH_LINK_CLASS}>
        Dashboard
      </Link>
      <Link to="/settings" className={AUTH_LINK_CLASS}>
        Settings
      </Link>
      <span className="hidden max-w-40 truncate text-stone-600 sm:inline" title={user.email}>
        {user.displayName ?? user.email}
      </span>
      <button
        type="button"
        onClick={() => {
          logout.mutate();
        }}
        disabled={logout.isPending}
        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-medium whitespace-nowrap text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-70"
      >
        Log out
      </button>
      {logout.isError && (
        <span role="alert" className="text-red-700">
          Couldn&rsquo;t log out. Try again.
        </span>
      )}
    </div>
  );
}
