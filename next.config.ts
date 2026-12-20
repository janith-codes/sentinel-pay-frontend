import type { NextConfig } from "next";

/**
 * Headers every response carries.
 *
 * This console shows balances and moves money, so it must never be framed by
 * another site (a clickjacked "Submit payment" is the obvious attack), must not
 * have its JSON sniffed into something executable, and should not hand the full
 * URL of a payment to whatever it links to.
 *
 * The Content-Security-Policy is deliberately limited to the directives that
 * need no per-request nonce: framing, `<base>`, form targets and plugins. A
 * `script-src` policy for a Next.js app needs a nonce on every inline script it
 * emits, which is a larger change than a header and is left out rather than
 * approximated with `'unsafe-inline'`, which would add a line that looks like
 * protection and is not.
 *
 * Strict-Transport-Security is the job of whatever terminates TLS in front of
 * this server; sent over plain HTTP it would be ignored anyway.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // The framework banner tells an attacker which exploits to try first and
  // tells a legitimate visitor nothing.
  poweredByHeader: false,

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },

  // `cacheComponents` and `partialPrefetching` are scaffolded on by
  // create-next-app. Both are switched off here on purpose.
  //
  // Every authenticated screen in this app reads the session cookie, and
  // `cacheComponents` requires each such dynamic read to sit behind its own
  // Suspense boundary or an explicit `"use cache"` directive. That buys
  // nothing for a dashboard whose pages are all per-user and uncacheable,
  // while making the token handling considerably easier to get wrong.
  cacheComponents: false,
  partialPrefetching: false,

  // Tailwind v4 is compiled through the Turbopack CSS loader, which is also
  // what the installed @tailwindcss/turbopack package provides. Next 16 uses
  // Turbopack for both `dev` and `build`.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  // The browser never talks to Spring Boot directly, so no API host ends up
  // in the client bundle and the backend needs no CORS configuration.
  // See src/lib/api/server-client.ts for the reasoning.
  reactStrictMode: true,
};

export default nextConfig;
