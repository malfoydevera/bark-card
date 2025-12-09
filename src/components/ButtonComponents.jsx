/* ==========================================================================
   ButtonComponents.jsx
   --------------------------------------------------------------------------
   Shared button and icon components for the landing page
   ========================================================================== */

import React from 'react';

/* -------------------- Icons -------------------- */
export const EyeIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M12 5c-5 0-9 5-9 7s4 7 9 7 9-5 9-7-4-7-9-7zm0 12c-2.76 0-5-2.24-5-5s2.24-5 5-5
         5 2.24 5 5-2.24 5-5 5zm0-8a3 3 0 100 6 3 3 0 000-6z"
      fill="currentColor"
    />
  </svg>
);

export const EyeOffIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M2.1 3.51L3.5 2.1 21.9 20.5 20.5 21.9l-3.1-3.1A11.3 11.3 0 0112 19c-5 0-9-5-9-7
         0-1.07 1.02-2.86 2.71-4.49l-3.61-3zM7.2 5.8C8.9 4.64 10.6 4 12 4c5 0 9 5 9 7
         0 .77-.55 2.02-1.59 3.36l-2.64-2.64A5 5 0 0010 6.59L7.2 5.8zM12 9a3 3 0 013 3
         c0 .33-.05.66-.15.96l-3.81-3.81c.3-.1.63-.15.96-.15zm-3 3c0-.33.05-.66.15-.96l3.81 3.81
         c-.3.1-.63.15-.96.15a3 3 0 01-3-3z"
      fill="currentColor"
    />
  </svg>
);

/* -------------------- Loading Button -------------------- */
export const LoadingButton = ({ isLoading, disabled, children, className = "", ...rest }) => (
  <button
    {...rest}
    className={className}
    disabled={isLoading || disabled}
    aria-busy={isLoading ? "true" : "false"}
  >
    {isLoading ? (
      <span className="d-inline-block me-2" style={{ width: 16, height: 16 }}>
        <span
          style={{
            display: "inline-block",
            width: 16,
            height: 16,
            border: "2px solid currentColor",
            borderTopColor: "transparent",
            borderRadius: "50%",
            animation: "spin 0.8s linear infinite",
            verticalAlign: "-3px",
          }}
        />
      </span>
    ) : null}
    {children}
  </button>
);