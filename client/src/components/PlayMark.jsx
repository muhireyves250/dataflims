// Soft-cornered white play triangle in the middle of a poster.
export default function PlayMark({ className = '' }) {
  return (
    <span className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
      <svg viewBox="0 0 24 24" className={`play-mark translate-x-[6%] transition duration-300 ${className}`}>
        <path d="M6.5 4.5v15l13-7.5Z" fill="currentColor" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
