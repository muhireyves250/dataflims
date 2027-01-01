import { createContext, useContext } from 'react';

// React Router reports every navigation as 'POP' to pages under <Routes location={...}>, which App uses
// for its sign-in windows. App reads the real value above that point and shares it here.
export const NavigationContext = createContext('POP');
export const usePageNavigationType = () => useContext(NavigationContext);
