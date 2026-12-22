import type { ReactNode } from 'react';

interface AuthCardProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthCard({ title, subtitle, children, footer }: AuthCardProps) {
  return (
    <div className="mx-auto max-w-md space-y-6 pt-8 sm:pt-16">
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-stone-600">{subtitle}</p>
      </div>
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">{children}</div>
      <p className="text-center text-sm text-stone-600">{footer}</p>
    </div>
  );
}

export const AUTH_LINK_CLASS =
  'font-medium text-teal-800 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700';
export const AUTH_SUBMIT_CLASS =
  'w-full rounded-xl bg-teal-700 px-6 py-3 text-base font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-70';
