// The switch at the top of the sign-in window.
export const accountTabs = (path) => [
  { to: '/login', label: 'Sign in', active: path === '/login' },
  { to: '/register', label: 'Create account', active: path === '/register' },
];
