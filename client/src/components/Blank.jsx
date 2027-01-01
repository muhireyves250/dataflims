// Empty space while data arrives, so the footer stays below the screen. Nothing is drawn.
export default function Blank() {
  return <div className="min-h-screen" aria-busy="true" />;
}
