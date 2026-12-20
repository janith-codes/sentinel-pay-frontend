/**
 * Which navigation a role sees, and which item is lit.
 *
 * Hiding "Operations" from a USER is a convenience rather than a control — the
 * backend refuses `/api/v1/admin/**` regardless — but it is the convenience
 * that stops a USER being shown a page that can only disappoint them, and it
 * is one `?.` away from showing everything to everyone.
 */
import { describe, expect, it } from "vitest";

import { isActive, visibleNavItems } from "@/components/layout/nav-items";
import type { SessionUser } from "@/types/api";

const USER: SessionUser = { username: "sp.user", roles: ["USER"] };
const ADMIN: SessionUser = { username: "sp.admin", roles: ["ADMIN"] };
const BOTH: SessionUser = { username: "both", roles: ["USER", "ADMIN"] };

const labels = (user: SessionUser | null) =>
  visibleNavItems(user).map((item) => item.label);

describe("visibleNavItems", () => {
  it("hides Operations from a USER", () => {
    expect(labels(USER)).not.toContain("Operations");
    expect(labels(USER)).toEqual([
      "Dashboard",
      "Payments",
      "Accounts",
      "Settings",
    ]);
  });

  it("shows Operations to an ADMIN", () => {
    expect(labels(ADMIN)).toContain("Operations");
  });

  it("shows it to someone holding both roles", () => {
    expect(labels(BOTH)).toContain("Operations");
  });

  /** A missing identity must fail closed, not render the admin menu. */
  it("hides role-gated items when there is no user at all", () => {
    expect(labels(null)).not.toContain("Operations");
  });

  it("keeps every ungated item available to every signed-in role", () => {
    for (const user of [USER, ADMIN, BOTH]) {
      expect(labels(user)).toEqual(
        expect.arrayContaining(["Dashboard", "Payments", "Accounts", "Settings"]),
      );
    }
  });
});

describe("isActive", () => {
  it("matches the item's own path", () => {
    expect(isActive("/payments", "/payments")).toBe(true);
  });

  it("keeps the parent lit on a detail route", () => {
    expect(isActive("/payments/9f3c1d2e", "/payments")).toBe(true);
  });

  /** The reason it matches on a boundary rather than a bare prefix. */
  it("does not light a different route that merely starts the same", () => {
    expect(isActive("/payments-archive", "/payments")).toBe(false);
  });

  it("does not light an unrelated route", () => {
    expect(isActive("/accounts", "/payments")).toBe(false);
  });
});
