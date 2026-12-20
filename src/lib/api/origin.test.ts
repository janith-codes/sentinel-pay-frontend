/**
 * The cross-site check is a security decision expressed as one boolean, and it
 * is the kind that fails silently in both directions: too strict and every
 * mutation breaks behind a reverse proxy, too loose and the second CSRF
 * defence is gone. Both directions are asserted here.
 */
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { isCrossSiteRequest } from "@/lib/api/origin";

/** A request as it reaches the handler, with the headers that decide this. */
function request(
  method: string,
  headers: Record<string, string>,
  url = "http://localhost:3000/bff/api/payments",
): NextRequest {
  return new NextRequest(url, { method, headers });
}

describe("isCrossSiteRequest", () => {
  it("allows a same-origin mutation", () => {
    expect(
      isCrossSiteRequest(
        request("POST", {
          host: "localhost:3000",
          origin: "http://localhost:3000",
        }),
      ),
    ).toBe(false);
  });

  /**
   * The regression this check was rewritten for. Comparing against
   * `request.url` refused this, because Next reports the origin the server is
   * bound to rather than the one the client addressed.
   */
  it("allows a same-origin mutation on a host the server was not bound to", () => {
    expect(
      isCrossSiteRequest(
        request("POST", {
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
        }),
      ),
    ).toBe(false);
  });

  /** Behind a TLS-terminating proxy the scheme differs by design. */
  it("allows a forwarded host whose origin is https while the hop is http", () => {
    expect(
      isCrossSiteRequest(
        request("POST", {
          host: "localhost:3000",
          "x-forwarded-host": "app.example.com",
          origin: "https://app.example.com",
        }),
      ),
    ).toBe(false);
  });

  it("takes the first entry when a proxy chain appends hosts", () => {
    expect(
      isCrossSiteRequest(
        request("POST", {
          "x-forwarded-host": "app.example.com, internal.local",
          origin: "https://app.example.com",
        }),
      ),
    ).toBe(false);
  });

  it("refuses a different site", () => {
    expect(
      isCrossSiteRequest(
        request("POST", {
          host: "localhost:3000",
          origin: "https://evil.example",
        }),
      ),
    ).toBe(true);
  });

  it("refuses the same host on a different port", () => {
    expect(
      isCrossSiteRequest(
        request("POST", {
          host: "localhost:3000",
          origin: "http://localhost:3001",
        }),
      ),
    ).toBe(true);
  });

  it("refuses an unparseable origin rather than guessing", () => {
    expect(
      isCrossSiteRequest(
        request("POST", { host: "localhost:3000", origin: "garbage" }),
      ),
    ).toBe(true);
  });

  it("refuses when there is no host to compare against", () => {
    const req = request("POST", { origin: "http://localhost:3000" });
    req.headers.delete("host");
    expect(isCrossSiteRequest(req)).toBe(true);
  });

  /**
   * Deliberate: a same-origin navigation and a non-browser client both look
   * like this, and SameSite=Lax still covers the browser case.
   */
  it("allows a mutation that carries no origin at all", () => {
    expect(isCrossSiteRequest(request("POST", { host: "localhost:3000" }))).toBe(
      false,
    );
  });

  it("never refuses a read, whatever the origin says", () => {
    for (const method of ["GET", "HEAD"]) {
      expect(
        isCrossSiteRequest(
          request(method, {
            host: "localhost:3000",
            origin: "https://evil.example",
          }),
        ),
      ).toBe(false);
    }
  });

  it("checks every mutating method, not just POST", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(
        isCrossSiteRequest(
          request(method, {
            host: "localhost:3000",
            origin: "https://evil.example",
          }),
        ),
      ).toBe(true);
    }
  });
});
