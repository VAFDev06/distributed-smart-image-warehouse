import React from 'react';

export function ImageGridSkeleton({ count = 15, compact = false }) {
  return (
    <div
      className={
        compact
          ? 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3'
          : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5'
      }
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-surface-elevated rounded-2xl border border-line overflow-hidden animate-pulse"
        >
          <div className="aspect-square bg-surface-subtle" />
          <div className="p-3 space-y-2">
            <div className="h-3.5 bg-surface-subtle rounded-md w-3/4" />
            <div className="h-3 bg-surface-subtle rounded-md w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div className="bg-surface-elevated border border-line rounded-2xl overflow-hidden divide-y divide-line animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-5 py-4 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-surface-subtle shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 bg-surface-subtle rounded w-1/3" />
            <div className="h-3 bg-surface-subtle rounded w-1/2" />
          </div>
          <div className="h-6 w-20 bg-surface-subtle rounded-full" />
        </div>
      ))}
    </div>
  );
}
