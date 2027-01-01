// Messages for ?auth_error=… codes the server adds when Google sign-in can't finish.
const GOOGLE_ERRORS = {
  google_unavailable: 'Google sign-in isn’t available right now.',
  google_failed: 'Google sign-in didn’t finish. Try again.',
};

export function googleError(code) {
  return GOOGLE_ERRORS[code] || '';
}
