// MARKESTATE vector mark — a geometric "M" that doubles as two rooflines / an
// upward line. Crisp at any size, gradient-filled, theme-independent.
export function LogoMark({ size = 34, radius = 11 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="40" height="40" rx={radius} fill="url(#mkLogoGrad)" />
      <path
        d="M9.5 29 L9.5 12.5 L20 22.5 L30.5 12.5 L30.5 29"
        stroke="#FFFFFF" strokeWidth="3.3" strokeLinejoin="round" strokeLinecap="round" fill="none"
      />
      <circle cx="20" cy="22.5" r="1.7" fill="#FFFFFF" />
      <defs>
        <linearGradient id="mkLogoGrad" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="0.55" stopColor="#06B6D4" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
      </defs>
    </svg>
  )
}

export default LogoMark
