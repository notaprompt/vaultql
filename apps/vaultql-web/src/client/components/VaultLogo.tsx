/**
 * VaultLogo -- minimal vector safe icon.
 *
 * Three elements only: rounded square body, single dial ring, center dot.
 * Reads clean at any size.
 */

export function VaultLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="VaultQL logo"
      className="vq-logo"
      style={{ flexShrink: 0 }}
    >
      {/* Safe body */}
      <rect
        x="1.5" y="1.5" width="25" height="25" rx="4"
        fill="#003c73" stroke="#4fc3f7" strokeWidth="1"
      />

      {/* Combination dial ring */}
      <circle
        cx="12.5" cy="14" r="6.5"
        fill="none" stroke="#4fc3f7" strokeWidth="1"
      />

      {/* Digi pad -- 3x3 grid inside dial */}
      <line x1="10.5" y1="12" x2="10.5" y2="16" stroke="#b3e5fc" strokeWidth="0.4" opacity="0.45" />
      <line x1="12.5" y1="12" x2="12.5" y2="16" stroke="#b3e5fc" strokeWidth="0.4" opacity="0.45" />
      <line x1="14.5" y1="12" x2="14.5" y2="16" stroke="#b3e5fc" strokeWidth="0.4" opacity="0.45" />
      <line x1="9.5" y1="13" x2="15.5" y2="13" stroke="#b3e5fc" strokeWidth="0.4" opacity="0.45" />
      <line x1="9.5" y1="15" x2="15.5" y2="15" stroke="#b3e5fc" strokeWidth="0.4" opacity="0.45" />

      {/* Handle -- T-bar: wider grip top, thin shaft */}
      <rect
        x="21.5" y="9.5" width="2.5" height="1.5" rx="0.5"
        fill="#4fc3f7" opacity="0.7"
      />
      <rect
        x="22" y="11" width="1.5" height="7" rx="0.75"
        fill="#4fc3f7" opacity="0.55"
      />
    </svg>
  );
}
