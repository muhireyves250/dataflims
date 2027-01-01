import { useLocation, useNavigate } from 'react-router-dom';
import useCloseAuth from './useCloseAuth.js';

// Where to go once someone has signed in. Anyone who was on the way to VIP (by choosing HD, for example)
// carries on to it, unless the account already has VIP: then it is straight back to the movie.
export default function useAfterSignIn() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const close = useCloseAuth();
  return (user) => {
    if (state?.next && !user?.subscribed) navigate(state.next, { replace: true, state: { background: state.background } });
    else if (state?.background) close();
    else navigate('/');
  };
}
