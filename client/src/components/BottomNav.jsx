import { Link, useLocation } from 'react-router-dom';
import { Heart, Ticket, UserRound } from 'lucide-react';

// Film reel, drawn to match the line weight of the other icons.
function Reel({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="7.4" r="1.7" /><circle cx="16.4" cy="10.6" r="1.7" /><circle cx="14.7" cy="15.7" r="1.7" /><circle cx="9.3" cy="15.7" r="1.7" /><circle cx="7.6" cy="10.6" r="1.7" />
      <path d="M12 21h9" />
    </svg>
  );
}

function Item({ icon: Icon, label, active, ...props }) {
  const As = props.to ? Link : 'button';
  return (
    <As
      {...props}
      {...(props.to ? {} : { type: 'button' })}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`grid flex-1 place-items-center h-full rounded-2xl transition-[color,transform] active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-8 focus-visible:outline-white ${active ? 'text-white' : 'text-zinc-300'}`}
    >
      <span className={`grid place-items-center w-11 h-11 rounded-full ${active ? 'bg-[radial-gradient(circle,rgba(143,188,236,0.35),transparent_70%)]' : ''}`}>
        <Icon className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
    </As>
  );
}

// Dark bar with a curved top, fixed to the bottom of phones. Search is in the header.
export default function BottomNav() {
  const location = useLocation();
  const page = location.state?.background || location;
  const plans = location.pathname === '/subscribe';
  return (
    <nav
      aria-label="Main"
      className="curved-top md:hidden [@media(orientation:landscape)_and_(max-height:500px)]:hidden fixed inset-x-0 bottom-0 z-[60] footer-glow pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex h-[76px] max-w-md mx-auto px-5 pt-1">
        <Item to="/" icon={Reel} label="Home" active={!plans && page.pathname === '/'} />
        <Item to="/saved" icon={Heart} label="Saved" active={!plans && page.pathname === '/saved'} />
        <Item to="/subscribe" state={{ background: page }} icon={Ticket} label="VIP" active={plans} />
        <Item icon={UserRound} label="Account and menu" onClick={() => window.dispatchEvent(new Event('dataflims:toggle-menu'))} />
      </div>
    </nav>
  );
}
