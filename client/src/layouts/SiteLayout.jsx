import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import BottomNav from '../components/BottomNav.jsx';
import { useAuth } from '../AuthContext.jsx';

// Thin bar across the top while the admin has made every movie free.
function FreeBar() {
  const { config } = useAuth();
  if (!config.freeMode) return null;
  return (
    <div className="sticky top-0 z-[51] h-[30px] bg-gradient-to-r from-emerald-700 via-emerald-600 to-emerald-700 text-white">
      <p className="max-w-[1520px] mx-auto px-4 h-full flex items-center justify-center gap-1.5 text-center text-[12.5px] sm:text-[13px] font-semibold whitespace-nowrap overflow-hidden">
        <span aria-hidden="true">🎉</span>
        <span className="truncate">{config.freeMessage || 'All movies are free right now.'}</span>
      </p>
    </div>
  );
}

export default function SiteLayout({ children, footer = true }) {
  const { config } = useAuth();
  return (
    // --freebar: height of the free-mode bar, so the header sits just below it.
    <div
      style={{ '--freebar': config.freeMode ? '30px' : '0px' }}
      className={`top-glow relative isolate bg-ink text-gray-100 min-h-screen flex flex-col font-sans pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0`}
    >
      <FreeBar />
      <Header />
      <main className="flex-1">{children}</main>
      {footer && <Footer />}
      <BottomNav />
    </div>
  );
}
