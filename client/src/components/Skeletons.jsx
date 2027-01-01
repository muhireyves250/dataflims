// Placeholder block for the admin pages while their data loads. The public site shows none.

export function Bone({ className = '' }) {
  return <span className={`skeleton block ${className}`} aria-hidden="true" />;
}
