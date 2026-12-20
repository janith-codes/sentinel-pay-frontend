/**
 * What the browser does when a call comes back 401.
 *
 * On a page that is showing data, a 401 means the session is gone — the refresh
 * token expired or was revoked, and the proxy has already cleared the cookies —
 * so the browser is sent to the login page, carrying the page it was on in
 * `next` so that signing in returns there.
 *
 * One kind of 401 is not a lost session: the ones that follow the user's own
 * sign-out. Signing out revokes the session, so a request still in flight, or
 * one re-issued when the cache is cleared while the page is still mounted, is
 * answered 401. Read as a lost session, that stamps the page the user just left
 * onto the login URL (`/login?next=/operations`), and whoever signs in next —
 * possibly with a different role — is sent there. `markSignedOut` and
 * `markSignedIn` bracket that window.
 *
 * Module state, not React state: the reader is the query cache's error
 * callback, which lives outside the component tree. It is per browser tab, and
 * a full page load starts it over, which is the right behaviour.
 */
let signedOut = false;

/** The user asked to leave: from here on a 401 is the sign-out itself. */
export function markSignedOut(): void {
  signedOut = true;
}

/** A sign-in succeeded: a 401 means a lost session again. */
export function markSignedIn(): void {
  signedOut = false;
}

/**
 * Where to send the browser after a 401, or `null` to leave it where it is.
 *
 * `null` after a deliberate sign-out (the sign-out flow navigates by itself)
 * and on the login page (there is nothing to return to).
 */
export function loginUrlAfterSessionLoss(location: {
  pathname: string;
  search: string;
}): string | null {
  if (signedOut) return null;
  if (location.pathname === "/login") return null;

  const next = `${location.pathname}${location.search}`;
  return `/login?next=${encodeURIComponent(next)}`;
}
