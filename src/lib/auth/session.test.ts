/**
 * Session cookie attributes.
 *
 * These are the properties the whole credential story rests on: both tokens
 * live in cookies the browser cannot read, and signing out removes them. They
 * are decided in one place and are a single keystroke from being wrong —
 * `httpOnly: false` would hand every token to any injected script, and it
 * would not fail a type check, a lint or a build. So they are asserted.
 *
 * This is the unit-level half of that proof. The other half is that no
 * `document.cookie` value exists in the browser at all, which is checked
 * against the running app.
 */
import { describe, expect, it } from "vitest";

import { COOKIE_SECURE } from "@/lib/env";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  USER_COOKIE,
  clearSession,
  parseSessionUser,
  writeSession,
  type SessionCookieOptions,
} from "@/lib/auth/session";
import type { AuthTokens } from "@/types/api";

interface Written {
  name: string;
  value: string;
  options: SessionCookieOptions;
}

/** The smallest thing that satisfies the jar interface, and records writes. */
function recordingJar() {
  const writes: Written[] = [];
  return {
    writes,
    set(name: string, value: string, options: SessionCookieOptions) {
      writes.push({ name, value, options });
    },
  };
}

const TOKENS: AuthTokens = {
  accessToken: "access-token-value",
  tokenType: "Bearer",
  expiresIn: 300,
  refreshToken: "refresh-token-value",
  refreshExpiresIn: 2_592_000,
  username: "demo.admin",
  roles: ["ADMIN"],
};

describe("writeSession", () => {
  it("writes exactly the three session cookies", () => {
    const jar = recordingJar();
    writeSession(jar, TOKENS);

    expect(jar.writes.map((w) => w.name)).toEqual([
      ACCESS_TOKEN_COOKIE,
      REFRESH_TOKEN_COOKIE,
      USER_COOKIE,
    ]);
  });

  /** The one that matters most: no token is reachable from page script. */
  it("marks every cookie httpOnly", () => {
    const jar = recordingJar();
    writeSession(jar, TOKENS);

    for (const write of jar.writes) {
      expect(write.options.httpOnly, `${write.name} must be httpOnly`).toBe(true);
    }
  });

  /** Withholds the cookie from cross-site POSTs — the CSRF case. */
  it("marks every cookie SameSite=Lax and site-wide", () => {
    const jar = recordingJar();
    writeSession(jar, TOKENS);

    for (const write of jar.writes) {
      expect(write.options.sameSite).toBe("lax");
      expect(write.options.path).toBe("/");
    }
  });

  it("takes Secure from configuration rather than hardcoding it", () => {
    const jar = recordingJar();
    writeSession(jar, TOKENS);

    for (const write of jar.writes) {
      expect(write.options.secure).toBe(COOKIE_SECURE);
    }
  });

  /**
   * Cookie lifetimes mirror the token lifetimes the backend reported. The
   * access cookie disappearing when its token expires is what the proxy reads
   * as "refresh before calling", so a hardcoded lifetime here would either
   * refresh needlessly or send a dead token upstream.
   */
  it("mirrors the reported token lifetimes", () => {
    const jar = recordingJar();
    writeSession(jar, TOKENS);

    const byName = Object.fromEntries(jar.writes.map((w) => [w.name, w.options]));
    expect(byName[ACCESS_TOKEN_COOKIE].maxAge).toBe(TOKENS.expiresIn);
    expect(byName[REFRESH_TOKEN_COOKIE].maxAge).toBe(TOKENS.refreshExpiresIn);
    expect(byName[USER_COOKIE].maxAge).toBe(TOKENS.refreshExpiresIn);
  });

  it("puts the identity in the user cookie and no credential with it", () => {
    const jar = recordingJar();
    writeSession(jar, TOKENS);

    const user = jar.writes.find((w) => w.name === USER_COOKIE)!;
    expect(JSON.parse(user.value)).toEqual({
      username: "demo.admin",
      roles: ["ADMIN"],
    });
    expect(user.value).not.toContain(TOKENS.accessToken);
    expect(user.value).not.toContain(TOKENS.refreshToken);
  });
});

describe("clearSession", () => {
  it("removes all three cookies with an immediate expiry", () => {
    const jar = recordingJar();
    clearSession(jar);

    expect(jar.writes.map((w) => w.name)).toEqual([
      ACCESS_TOKEN_COOKIE,
      REFRESH_TOKEN_COOKIE,
      USER_COOKIE,
    ]);
    for (const write of jar.writes) {
      expect(write.value).toBe("");
      expect(write.options.maxAge).toBe(0);
      // Attributes must still match, or the browser keeps the original cookie.
      expect(write.options.path).toBe("/");
      expect(write.options.sameSite).toBe("lax");
    }
  });
});

describe("parseSessionUser", () => {
  it("reads a well-formed identity", () => {
    expect(
      parseSessionUser(JSON.stringify({ username: "demo.admin", roles: ["ADMIN"] })),
    ).toEqual({ username: "demo.admin", roles: ["ADMIN"] });
  });

  /** The cookie is httpOnly, but it is still only a hint — never trust it. */
  it("drops roles it does not recognise", () => {
    expect(
      parseSessionUser(
        JSON.stringify({ username: "x", roles: ["ADMIN", "SUPERUSER", 7, null] }),
      ),
    ).toEqual({ username: "x", roles: ["ADMIN"] });
  });

  it("returns null for anything malformed rather than throwing", () => {
    for (const raw of [
      undefined,
      "",
      "not json",
      "null",
      "[]",
      JSON.stringify({ roles: ["ADMIN"] }),
      JSON.stringify({ username: 42 }),
    ]) {
      expect(parseSessionUser(raw), `input: ${String(raw)}`).toBeNull();
    }
  });

  it("treats a missing roles array as no roles, not as a crash", () => {
    expect(parseSessionUser(JSON.stringify({ username: "x" }))).toEqual({
      username: "x",
      roles: [],
    });
  });
});
