import React from 'react';

export function Logo({ size = 'md', showWordmark = true, className = '' }) {
  const boxSizes = {
    sm: 'w-7 h-7 rounded-lg',
    md: 'w-8 h-8 rounded-xl',
    lg: 'w-10 h-10 rounded-xl',
  };
  const svgSizes = {
    sm: 'w-4 h-4',
    md: 'w-[18px] h-[18px]',
    lg: 'w-5 h-5',
  };

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className={`${boxSizes[size] || boxSizes.md} bg-brand-600 text-white flex items-center justify-center shadow-soft shrink-0`}
      >
        <svg viewBox="0 0 24 24" fill="none" className={svgSizes[size] || svgSizes.md} aria-hidden="true">
          <path
            d="M12 3L20.5 7.75V16.25L12 21L3.5 16.25V7.75L12 3Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.75" fill="currentColor" />
        </svg>
      </span>
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="font-bold tracking-tight text-ink text-[15px]">Smart Image Warehouse</span>
        </span>
      )}
    </span>
  );
}
