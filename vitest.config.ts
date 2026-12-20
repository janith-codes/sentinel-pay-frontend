/**
 * Unit tests only.
 *
 * These cover the pure logic that decides something — the cross-site check and
 * the money formatters — rather than rendering components. A DOM environment
 * and a component-testing library would be the next step if there were
 * component behaviour worth pinning; there is not much yet, and an unused test
 * harness is a maintenance cost with no return.
 *
 * `node` environment because nothing here touches the DOM: the origin check
 * runs on the server, and the formatters are plain functions.
 */
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // Mirrors the `@/*` path alias in tsconfig.json.
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws by design outside a React Server Component, which
      // would stop the server-side modules being unit tested at all. Only the
      // test runner sees this stub; Next still resolves the real package, so a
      // server module leaking into a client bundle remains a build error.
      "server-only": fileURLToPath(
        new URL("./src/test/server-only-stub.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
