import React from 'react';

export function Card({ className = '', padded = true, children, ...props }) {
  return (
    <div
      className={`bg-surface-elevated border border-line rounded-2xl shadow-soft ${
        padded ? 'p-5 sm:p-6' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
