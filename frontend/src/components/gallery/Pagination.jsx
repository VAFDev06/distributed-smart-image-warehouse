import React from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export function Pagination({ page, totalPages, totalItems, onPageChange, isLoading = false }) {
  if (!totalPages || totalPages <= 1) return null;

  const getPages = () => {
    const pages = [];
    const maxVisible = 5;
    let start = Math.max(1, page - Math.floor(maxVisible / 2));
    let end = Math.min(totalPages, start + maxVisible - 1);
    if (end - start + 1 < maxVisible) {
      start = Math.max(1, end - maxVisible + 1);
    }
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  const navBtn =
    'h-9 w-9 inline-flex items-center justify-center rounded-xl border border-line bg-surface-elevated hover:bg-surface-subtle text-ink-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors';

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8 mt-8 border-t border-line">
      <p className="text-xs sm:text-sm text-ink-secondary">
        Page <span className="font-semibold text-ink">{page}</span> of{' '}
        <span className="font-semibold text-ink">{totalPages}</span>
        {typeof totalItems === 'number' && (
          <>
            {' '}
            &middot; <span className="font-semibold text-ink">{totalItems.toLocaleString()}</span> total assets
          </>
        )}
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={page <= 1 || isLoading}
          aria-label="First page"
          className={navBtn}
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1 || isLoading}
          aria-label="Previous page"
          className={navBtn}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {getPages().map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => onPageChange(num)}
            disabled={isLoading}
            aria-current={page === num ? 'page' : undefined}
            className={`h-9 min-w-[36px] px-2.5 rounded-xl text-sm font-semibold transition-colors ${
              page === num
                ? 'bg-brand-600 text-white shadow-soft'
                : 'border border-line bg-surface-elevated text-ink-secondary hover:bg-surface-subtle hover:text-ink'
            }`}
          >
            {num}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages || isLoading}
          aria-label="Next page"
          className={navBtn}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={page >= totalPages || isLoading}
          aria-label="Last page"
          className={navBtn}
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
