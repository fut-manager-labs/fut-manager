export default function Football({ size = 24, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="14" />
      <path d="m16 10 5.7 4.2-2.2 6.7h-7l-2.2-6.7Z" fill="currentColor" />
      <path d="M16 10V5m5.7 9.2 5.2-1.7m-7.4 8.4 3.2 4.4m-10.2-4.4-3.2 4.4m1-11.1-5.2-1.7M11.5 2.8 16 5l4.5-2.2M29 10.8l-2.1 1.7.7 4.9M27 24.7l-4.3.6-2.7 4.1M12 29.4l-2.7-4.1-4.3-.6M4.4 17.4l.7-4.9L3 10.8" />
    </svg>
  );
}
