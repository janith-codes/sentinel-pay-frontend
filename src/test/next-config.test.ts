/**
 * The security headers are configuration, which is exactly what gets lost in a
 * refactor without anyone noticing: the app still works and the page is still
 * frameable. This pins the ones that matter.
 */
import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

async function headersFor(path: string): Promise<Record<string, string>> {
  const rules = await nextConfig.headers!();
  const matching = rules.filter((rule) => rule.source === "/:path*");
  expect(matching.length, `no header rule covers ${path}`).toBeGreaterThan(0);

  return Object.fromEntries(
    matching.flatMap((rule) => rule.headers.map((h) => [h.key.toLowerCase(), h.value])),
  );
}

describe("next.config security headers", () => {
  it("forbids framing, in both the legacy header and the CSP directive", async () => {
    const headers = await headersFor("/login");

    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  });

  it("turns off MIME sniffing and limits what the Referer reveals", async () => {
    const headers = await headersFor("/payments/some-id");

    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  });

  it("does not advertise the framework", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("never weakens the policy with 'unsafe-inline' just to look complete", async () => {
    const headers = await headersFor("/login");

    expect(headers["content-security-policy"]).not.toContain("unsafe-inline");
  });
});
