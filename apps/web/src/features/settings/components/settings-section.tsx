import type { ReactNode } from 'react';

interface SettingsSectionProps {
  title: string;
  description: string;
  children: ReactNode;
  /** Draws the section as a destructive area. */
  danger?: boolean;
}

export function SettingsSection({
  title,
  description,
  children,
  danger = false,
}: SettingsSectionProps) {
  const headingId = `${title.toLowerCase().replace(/\s+/g, '-')}-heading`;

  return (
    <section
      aria-labelledby={headingId}
      className={`space-y-4 rounded-2xl border bg-white p-6 ${danger ? 'border-red-200' : 'border-stone-200'}`}
    >
      <div className="space-y-1">
        <h2 id={headingId} className={`text-lg font-semibold ${danger ? 'text-red-800' : ''}`}>
          {title}
        </h2>
        <p className="text-sm text-stone-600">{description}</p>
      </div>
      {children}
    </section>
  );
}

export function FormStatus({ message }: { message: string | null }) {
  return message === null ? null : (
    <p role="status" className="text-sm text-teal-800">
      {message}
    </p>
  );
}

export const PRIMARY_BUTTON_CLASS =
  'rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-70';
