import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { UserMenu } from '../features/auth/components/user-menu';

export function AppLayout({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const widthClass = wide ? 'max-w-5xl' : 'max-w-3xl';
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <header
        className={`mx-auto flex w-full ${widthClass} flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-6`}
      >
        <Link to="/" className="text-lg font-bold tracking-tight whitespace-nowrap">
          <span aria-hidden="true" className="mr-2 inline-block size-3 rounded-sm bg-teal-700" />
          URL Shortener
        </Link>
        <UserMenu />
      </header>
      <main className={`mx-auto w-full ${widthClass} flex-1 px-6 pb-16`}>{children}</main>
    </div>
  );
}
