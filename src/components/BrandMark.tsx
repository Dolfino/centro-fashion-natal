export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Arco externo (C) */}
      <path
        d="M 38.94 11.46 A 19.5 19.5 0 1 0 38.94 36.54"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      {/* Arco intermediário (magenta oficial) */}
      <path
        d="M 36.97 18.22 A 14.2 14.2 0 1 0 31.53 36.04"
        stroke="#EC0077"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      {/* Arco interno (C) */}
      <path
        d="M 29.23 16.80 A 8.9 8.9 0 1 0 31.38 28.98"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
