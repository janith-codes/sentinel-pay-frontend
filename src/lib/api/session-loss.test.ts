/**
 * After the user's own sign-out the session is revoked, so anything still in
 * flight comes back 401. Redirecting on those as if the session had expired put
 * the page the user had just left into the login URL (`/login?next=/accounts`),
 * and the next person to sign in was sent there. These cases pin both halves:
 * a lost session still goes to the login page with a way back, and a deliberate
 * sign-out does not.
 */
import { afterEach, describe, expect, it } from "vitest";

import {
  loginUrlAfterSessionLoss,
  markSignedIn,
  markSignedOut,
} from "@/lib/api/session-loss";

afterEach(() => {
  // Module state: leave it as a fresh tab would find it.
  markSignedIn();
});

describe("loginUrlAfterSessionLoss", () => {
  it("sends a lost session to the login page, remembering the page it was on", () => {
    expect(
      loginUrlAfterSessionLoss({ pathname: "/accounts", search: "" }),
    ).toBe("/login?next=%2Faccounts");
  });

  it("keeps the filters of the page, encoded so they survive as one value", () => {
    expect(
      loginUrlAfterSessionLoss({
        pathname: "/payments",
        search: "?status=REJECTED&page=2",
      }),
    ).toBe("/login?next=%2Fpayments%3Fstatus%3DREJECTED%26page%3D2");
  });

  it("does nothing on the login page itself, where there is nothing to return to", () => {
    expect(
      loginUrlAfterSessionLoss({ pathname: "/login", search: "?next=%2Fpayments" }),
    ).toBeNull();
  });

  /** The regression: the 401s that the sign-out itself causes. */
  it("does nothing after the user has signed out, so the login URL stays clean", () => {
    markSignedOut();

    expect(
      loginUrlAfterSessionLoss({ pathname: "/accounts", search: "" }),
    ).toBeNull();
    expect(
      loginUrlAfterSessionLoss({ pathname: "/operations", search: "" }),
    ).toBeNull();
  });

  it("treats a 401 as a lost session again once somebody has signed in", () => {
    markSignedOut();
    markSignedIn();

    expect(
      loginUrlAfterSessionLoss({ pathname: "/dashboard", search: "" }),
    ).toBe("/login?next=%2Fdashboard");
  });

  it("is idempotent in both directions", () => {
    markSignedOut();
    markSignedOut();
    expect(loginUrlAfterSessionLoss({ pathname: "/x", search: "" })).toBeNull();

    markSignedIn();
    markSignedIn();
    expect(loginUrlAfterSessionLoss({ pathname: "/x", search: "" })).toBe(
      "/login?next=%2Fx",
    );
  });
});
