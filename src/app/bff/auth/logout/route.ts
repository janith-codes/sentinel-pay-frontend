/**
 * POST /bff/auth/logout
 *
 * Revokes the session upstream, then clears the cookies here.
 *
 * The local clear happens whatever the backend says. Logout that can fail is
 * not logout: if the revocation store is unreachable the backend answers 503,
 * and leaving the user signed in at that point would be the wrong answer to
 * the only question they asked. The access token is short-lived and the
 * refresh token is discarded here, so the exposure from a revocation that did
 * not land is bounded by the access token's remaining lifetime.
 *
 * ---------------------------------------------------------------------------
 * Why this refreshes before revoking
 * ---------------------------------------------------------------------------
 * The backend identifies the session to revoke from the bearer token, so
 * without a live access token there is nothing to revoke *with*. The access
 * cookie expires with its token — minutes, not hours — so "signed in, idle for
 * a while, clicked sign out" is the ordinary case, not an edge one. Reading
 * only the access cookie meant that case cleared the browser's cookies and
 * never told the backend anything, leaving the refresh family live for its
 * full lifetime: the user saw a logged-out UI while the session stayed usable
 * by anyone holding the refresh token.
 *
 * So when the access cookie is gone and the refresh cookie is not, spend one
 * refresh to obtain a token worth revoking. It goes through the same
 * single-flight as every other exchange, so it cannot trip the backend's
 * reuse detector against a concurrent request.
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { isCrossSiteRequest } from "@/lib/api/origin";
import { logout, refreshTokens } from "@/lib/auth/token-exchange";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  clearSession,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json(
      {
        type: "/errors/cross-site-request",
        status: 403,
        detail: "Cross-site requests are not accepted.",
      },
      { status: 403, headers: { "content-type": "application/problem+json" } },
    );
  }

  let bearer = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!bearer && refreshToken) {
    try {
      bearer = (await refreshTokens(refreshToken)).accessToken;
    } catch (error) {
      // Nothing to revoke with, and nothing more to try. If the refresh token
      // was already spent or expired the session is finished anyway, which is
      // the outcome being asked for.
      console.warn("Could not obtain a token to revoke the session with:", error);
    }
  }

  if (bearer) {
    try {
      await logout(bearer);
    } catch (error) {
      // Logged, not surfaced. See the note at the top of this file.
      console.warn("Upstream logout did not complete:", error);
    }
  }

  const response = new NextResponse(null, {
    status: 204,
    headers: { "cache-control": "no-store" },
  });

  clearSession(response.cookies);
  return response;
}
