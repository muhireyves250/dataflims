import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// Closes a sign-in/register window opened over another page, returning to that page.
export default function useCloseAuth() {
  const navigate = useNavigate();
  const location = useLocation();
  const background = location.state?.background;
  return useCallback(() => {
    if (background && window.history.state?.idx > 0) navigate(-1);
    else if (background) navigate(`${background.pathname}${background.search || ''}`, { replace: true });
    else navigate('/');
  }, [background, navigate]);
}

