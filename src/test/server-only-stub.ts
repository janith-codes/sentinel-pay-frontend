/**
 * Stands in for the `server-only` package under Vitest.
 *
 * `server-only` is a guard, not a library: imported outside a React Server
 * Component it throws on purpose, which is exactly what makes it useful in the
 * app and useless in a test runner. Aliasing it to this empty module lets the
 * server-side modules be unit tested without weakening the guard anywhere the
 * bundler actually applies it — Next still resolves the real package, so a
 * `server-only` module leaking into a client bundle is still a build error.
 */
export {};
