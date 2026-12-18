/**
 * The truck drawing, used by the opening screen and the app bar. Decorative. Colors come from the
 * --truck-* variables in index.css, so it follows the theme. While `moving`, CSS bobs the body and
 * runs the speed lines; the speed lines are invisible unless that animation runs.
 */
export function LogoTruck({ className, moving }: { className?: string; moving: boolean }) {
  return (
    <svg
      viewBox="-4 0 124 64"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`logo-truck ${className ?? ""}`}
      data-moving={moving ? "" : undefined}
    >
      <g className="speed" stroke="var(--truck-ink)" strokeWidth="2.5">
        <path d="M2 22h9" />
        <path d="M-2 30h11" />
        <path d="M3 38h7" />
      </g>
      <g className="body">
        <rect
          x="14"
          y="12"
          width="58"
          height="34"
          rx="3"
          fill="var(--truck-trailer)"
          stroke="var(--truck-ink)"
          strokeWidth="2.5"
        />
        <path d="M24 23h16M24 29h12M24 35h20" stroke="var(--truck-ink)" strokeWidth="2.5" />
        <path d="M72 42h3" stroke="var(--truck-ink)" strokeWidth="2.5" />
        <path
          d="M75 46V20q0-3 3-3h15q2 0 3.2 1.6L104 31h3q5 0 5 5v10Z"
          fill="var(--truck-cab)"
          stroke="var(--truck-ink)"
          strokeWidth="2.5"
        />
        <path
          d="M80 22h11.5l5.5 9H80Z"
          fill="var(--truck-window)"
          stroke="var(--truck-ink)"
          strokeWidth="2"
        />
        <rect x="81" y="12" width="10" height="5" rx="2.5" fill="var(--truck-ink)" />
        <rect x="108" y="35" width="3" height="3" rx="1" fill="var(--truck-amber)" />
        <path d="M12 46h101" stroke="var(--truck-ink)" strokeWidth="2.5" />
      </g>
      <g className="wheels">
        {[27, 39, 87, 101].map((cx) => (
          <g key={cx}>
            <circle
              cx={cx}
              cy="48"
              r="5.5"
              fill="var(--truck-wheel)"
              stroke="var(--truck-ink)"
              strokeWidth="2.5"
            />
            <circle cx={cx} cy="48" r="2" fill="var(--truck-amber)" />
          </g>
        ))}
      </g>
    </svg>
  );
}
