import React from "react";

/** A plain football, drawn to read clearly at 14 px (lucide has no ball icon). */
export function BallIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.2" />
      <path d="M12 8.1 15.4 10.6 14.1 14.6H9.9L8.6 10.6Z" fill="currentColor" stroke="none" />
      <path d="M12 8.1V3.3M15.4 10.6 20 9M14.1 14.6 17 18.6M9.9 14.6 7 18.6M8.6 10.6 4 9" />
    </svg>
  );
}
