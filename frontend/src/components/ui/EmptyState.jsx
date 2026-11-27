import React from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';
import { Button } from './Button';

export function EmptyState({ icon = null, title, description, action = null, className = '' }) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-16 px-6 rounded-2xl border border-dashed border-line-strong bg-surface-elevated/60 ${className}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-surface-subtle text-ink-muted flex items-center justify-center mb-4">
        {icon || <Inbox className="w-6 h-6" />}
      </div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {description && <p className="text-sm text-ink-secondary mt-1.5 max-w-md">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', message, onRetry = null }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/5">
      <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {message && <p className="text-sm text-ink-secondary mt-1.5 max-w-md">{message}</p>}
      {onRetry && (
        <div className="mt-5">
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
