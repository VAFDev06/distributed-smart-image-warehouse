import React from 'react';
import { Loader2, Sparkles, CheckCircle2, AlertCircle, Cpu } from 'lucide-react';
import { Badge } from '../ui/Badge';

export function LiveGenerationPanel({
  query,
  status = 'GENERATING',
  message = '',
  completedCount = 0,
  totalExpected = 4,
  activeWorkers = null,
}) {
  const isDone = status === 'COMPLETED';
  const isFailed = status === 'FAILED';
  const pct = isDone
    ? 100
    : Math.min(92, Math.max(12, Math.round((completedCount / Math.max(1, totalExpected)) * 100)));

  return (
    <div className="rounded-2xl border border-brand-200 dark:border-brand-500/30 bg-brand-50/60 dark:bg-brand-500/10 p-5 shadow-soft animate-slide-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
            {isDone ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : isFailed ? (
              <AlertCircle className="w-5 h-5" />
            ) : (
              <Loader2 className="w-5 h-5 animate-spin" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone={isDone ? 'success' : isFailed ? 'danger' : 'brand'} dot pulse={!isDone && !isFailed}>
                {isDone ? 'Generation complete' : isFailed ? 'Generation failed' : 'Generating in real time'}
              </Badge>
              {typeof activeWorkers === 'number' && !isDone && (
                <span className="text-xs text-ink-muted inline-flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5" />
                  {activeWorkers > 0 ? `${activeWorkers} active engines` : 'Queued for next available engine'}
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-bold text-ink mt-1.5">
              {isDone
                ? `New assets for "${query}" have been added to the warehouse`
                : `Creating fresh visual assets for "${query}"`}
            </h3>
            <p className="text-xs sm:text-sm text-ink-secondary mt-0.5">
              {message ||
                'Showing semantically similar assets while our distributed AI engines render new images. Results appear automatically and are saved for reuse.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs font-mono font-semibold text-brand-700 dark:text-brand-300 bg-surface-elevated px-3 py-1.5 rounded-xl border border-line">
          <Sparkles className="w-3.5 h-3.5" />
          <span>
            {completedCount}/{totalExpected} ready
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-4 h-1.5 w-full rounded-full bg-brand-200/70 dark:bg-brand-500/20 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isFailed ? 'bg-rose-500' : isDone ? 'bg-emerald-500' : 'bg-brand-600'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
