/**
 * Same-origin check for mutating requests.
 *
 * ---------------------------------------------------------------------------
 * What this is for
 * ---------------------------------------------------------------------------
 * Session cookies are sent by the browser automatically, which is a CSRF
 * surface that a bearer header does not have. `SameSite=Lax` is the primary
 * defence — it withholds the cookie from any cross-site POST — and this is the
 * second, independent one: a mutating request whose `Origin` is not this site
 * is refused outright.
 *
 * ---------------------------------------------------------------------------
 * Why it compares against the Host header and not `request.url`
 * ---------------------------------------------------------------------------
 * `NextRequest.url` reports the origin the server is *bound* to, not the one
 * the client addressed. Verified against the running dev server: a request to
 * `http://127.0.0.1:3000` carrying `Origin: http://127.0.0.1:3000` — a
 * perfectly same-origin request — was refused as cross-site, because
 * `request.url` said `localhost:3000`.
 *
 * That is a development curiosity and a production outage. Served behind a
 * reverse proxy, the browser sends `Origin: https://app.example.com` while the
 * internal request is `http://localhost:3000`, so comparing against
 * `request.url` would reject every login, every payment and every re-drive.
 *
 * The host the request actually arrived at is the right thing to compare, and
 * it is what the browser derived its `Origin` from for a same-origin call.
 * `X-Forwarded-Host` takes precedence because that is where a proxy puts it.
 *
 * Only the host is compared, not the scheme: a TLS-terminating proxy makes the
 * browser's `https` origin and the internal `http` request disagree on scheme
 * by design, and a scheme mismatch is not a CSRF vector — an attacker cannot
 * cause a browser to send this site's own name as the `Origin`.
 */
import type { NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** The host this request was addressed to, as the browser saw it. */
function addressedHost(request: NextRequest): string | null {
  // A proxy may append to an existing value, so take the first entry.
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0];
  const host = forwarded?.trim() || request.headers.get("host")?.trim();
  return host || null;
}

/**
 * Whether a request should be refused as cross-site.
 *
 * Non-mutating methods are always allowed: they are not the CSRF case, and the
 * backend enforces authorisation on every one of them regardless.
 *
 * A request with no `Origin` header is allowed. That is what a same-origin
 * navigation and a non-browser client both look like, and `SameSite=Lax` still
 * covers the browser case. Refusing them would break `curl` against a local
 * instance for no security gain.
 */
export function isCrossSiteRequest(request: NextRequest): boolean {
  if (!MUTATING_METHODS.has(request.method)) return false;

  const origin = request.headers.get("origin");
  if (!origin) return false;

  const host = addressedHost(request);
  // No host to compare against means the check cannot be made, so refuse
  // rather than assume. A browser always sends one.
  if (!host) return true;

  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}
