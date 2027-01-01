import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, forget, peek, remember } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [config, setConfig] = useState(() => ({
    appName: 'Dataflims',
    subscriptionPriceMonthly: 3000,
    subscriptionPriceWeekly: 1000,
    whatsappNumber: '250793557670',
    whatsappDisplay: '0793 557 670',
    ...peek('/api/config'),
  }));
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const [me, cfg] = await Promise.all([api('/api/me'), api('/api/config')]);
    setUser(me.user);
    setAdmin(me.admin);
    setConfig(cfg);
    remember('/api/config', cfg);
    // Only tells the header what to draw first after a reload; nothing about the account itself is kept.
    try {
      localStorage.setItem('account-state', me.user ? (me.user.subscribed ? 'subscribed' : 'member') : '');
    } catch { /* storage is blocked */ }
    return me.user;
  }

  useEffect(() => {
    refresh().catch(() => {}).finally(() => setLoading(false));
  }, []);

  // Site settings (free mode, payment numbers) can change while a tab is open:
  // check again every 30 seconds and whenever the visitor comes back to the tab.
  useEffect(() => {
    const reload = () => api('/api/config').then(setConfig).catch(() => {});
    const onVisible = () => document.visibilityState === 'visible' && reload();
    const timer = setInterval(reload, 30000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Movie pages remember who may download, and free mode changes that.
  const lastFreeMode = useRef();
  useEffect(() => {
    if (config.freeMode === undefined) return;
    if (lastFreeMode.current !== undefined && lastFreeMode.current !== config.freeMode) forget();
    lastFreeMode.current = config.freeMode;
  }, [config.freeMode]);

  const value = useMemo(() => ({ user, admin, config, loading, setUser, setAdmin, refresh }), [user, admin, config, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
