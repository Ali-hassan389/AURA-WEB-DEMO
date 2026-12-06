import React from 'react';

interface AuraLogoProps {
  className?: string;
}

export const AuraLogo: React.FC<AuraLogoProps> = ({ className = 'w-7 h-7' }) => {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        width="36"
        height="36"
        rx="9"
        className="fill-slate-900 dark:fill-blue-600"
      />
      {/* Isometric routing chevron + autonomous node */}
      <path
        d="M18 7.5L27.5 25.5H22.8L18 16.1L13.2 25.5H8.5L18 7.5Z"
        className="fill-blue-400 dark:fill-white"
      />
      <circle
        cx="18"
        cy="23.5"
        r="2.6"
        className="fill-white dark:fill-slate-950"
      />
      <path
        d="M11 14.5H13.5M22.5 14.5H25"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        className="text-slate-400 dark:text-blue-200"
      />
    </svg>
  );
};
