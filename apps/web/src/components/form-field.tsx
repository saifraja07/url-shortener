import { useId } from 'react';

interface FormFieldProps {
  label: string;
  type: 'text' | 'email' | 'password' | 'url' | 'datetime-local';
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
  hint?: string;
}

export function FormField({
  label,
  type,
  autoComplete,
  value,
  onChange,
  error,
  hint,
}: FormFieldProps) {
  const inputId = useId();
  const messageId = useId();
  const describedBy = (error ?? hint) ? messageId : undefined;

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium text-stone-800">
        {label}
      </label>
      <input
        id={inputId}
        type={type}
        autoComplete={autoComplete}
        autoCapitalize="off"
        spellCheck={false}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy}
        className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 aria-invalid:border-red-500"
      />
      {error !== undefined ? (
        <p id={messageId} role="alert" className="mt-1 text-sm text-red-700">
          {error}
        </p>
      ) : (
        hint !== undefined && (
          <p id={messageId} className="mt-1 text-sm text-stone-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
