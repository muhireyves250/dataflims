import AuthModal from '../components/AuthModal.jsx';
import AuthShell, { PrimaryLink } from '../components/AuthShell.jsx';

const TITLE = 'Not open yet';

// Shown in place of sign-in and VIP while the site runs without a database (config.staticMode).
function Body() {
  return (
    <>
      <p className="mb-6 text-[16px] leading-relaxed text-zinc-200">Accounts and VIP are not open yet. You can watch every movie for free, without an account.</p>
      <PrimaryLink to="/">Browse movies</PrimaryLink>
    </>
  );
}

export function NotOpenYetModal() {
  return <AuthModal title={TITLE}><Body /></AuthModal>;
}

export default function NotOpenYet() {
  return <AuthShell title={TITLE}><Body /></AuthShell>;
}
