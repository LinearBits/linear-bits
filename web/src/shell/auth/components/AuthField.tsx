import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

export function AuthField({
  id,
  label,
  type = 'text',
  inputMode,
  value,
  onChange,
  onBlur,
  placeholder,
  autoComplete,
  maxLength,
  required,
  invalid,
  error,
  leading,
  trailing,
  footer,
}: {
  id?: string;
  label: string;
  type?: string;
  inputMode?: ComponentProps<'input'>['inputMode'];
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  required?: boolean;
  invalid?: boolean;
  error?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="auth-field flex flex-col gap-1.5 text-start">
      <label className="auth-field__label text-xs font-medium text-foreground-light" htmlFor={id}>
        {label}
      </label>
      <div className="auth-field__control relative">
        {leading ? (
          <div className="auth-field__leading pointer-events-none absolute inset-y-0 start-3 flex items-center text-ink3/80">
            {leading}
          </div>
        ) : null}
        <input
          id={id}
          type={type}
          inputMode={inputMode}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          maxLength={maxLength}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={error && id ? `${id}-error` : undefined}
          className={cn(
            'auth-field__input min-h-[2.25rem] w-full rounded-md border bg-field py-0 text-[0.8125rem] leading-none text-ink outline-none transition-[color,background-color,border-color,box-shadow]',
            'placeholder:text-foreground-lighter focus:border-border-brand focus:ring-2 focus:ring-brand-500/20',
            leading ? 'ps-9' : 'px-3',
            trailing ? 'pe-10' : leading ? 'pe-3' : undefined,
            invalid
              ? 'border-border-destructive focus:border-bad focus:ring-bad/15'
              : 'border-border-control',
          )}
        />
        {trailing ? (
          <div className="auth-field__trailing absolute inset-y-0 end-1 flex items-center">
            {trailing}
          </div>
        ) : null}
      </div>
      {error ? (
        <p
          id={id ? `${id}-error` : undefined}
          className="auth-field__error text-[length:var(--fs-xs,12px)] text-bad"
        >
          {error}
        </p>
      ) : null}
      {footer}
    </div>
  );
}
