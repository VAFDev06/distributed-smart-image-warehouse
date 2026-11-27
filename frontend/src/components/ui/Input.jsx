import React from 'react';

const baseField =
  'w-full bg-surface-elevated text-ink placeholder:text-ink-muted border border-line hover:border-line-strong focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 focus:outline-none transition-colors rounded-xl text-sm';

export function Input({ label, helper, error, id, className = '', leftIcon = null, ...props }) {
  const inputId = id || (label ? `field-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-ink-secondary">
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          className={`${baseField} h-10 ${leftIcon ? 'pl-9 pr-3' : 'px-3.5'} ${
            error ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/15' : ''
          } ${className}`}
          {...props}
        />
      </div>
      {error ? (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : helper ? (
        <p className="text-xs text-ink-muted">{helper}</p>
      ) : null}
    </div>
  );
}

export function Textarea({ label, helper, error, id, className = '', ...props }) {
  const fieldId = id || (label ? `field-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-ink-secondary">
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        className={`${baseField} px-3.5 py-2.5 resize-y ${
          error ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/15' : ''
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : helper ? (
        <p className="text-xs text-ink-muted">{helper}</p>
      ) : null}
    </div>
  );
}

export function Select({ label, helper, error, id, className = '', children, ...props }) {
  const fieldId = id || (label ? `field-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-ink-secondary">
          {label}
        </label>
      )}
      <select
        id={fieldId}
        className={`${baseField} h-10 px-3 cursor-pointer ${
          error ? 'border-rose-500' : ''
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : helper ? (
        <p className="text-xs text-ink-muted">{helper}</p>
      ) : null}
    </div>
  );
}
