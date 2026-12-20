import { describe, expect, it } from "vitest";

import { keyForSubmission, requestSignature } from "./idempotency";

const ACCOUNT = "3f2b8c1e-5d4a-4e7b-9a10-1c2d3e4f5a6b";

function counter() {
  let n = 0;
  return () => `minted-${++n}`;
}

describe("requestSignature", () => {
  it("is the same for the same request", () => {
    const a = requestSignature({ accountId: ACCOUNT, amount: "10.00", currency: "LKR" });
    const b = requestSignature({ accountId: ACCOUNT, amount: "10.00", currency: "LKR" });

    expect(a).toBe(b);
  });

  it("ignores surrounding whitespace and the case of the currency", () => {
    const a = requestSignature({ accountId: ACCOUNT, amount: "10.00", currency: "LKR" });
    const b = requestSignature({ accountId: ` ${ACCOUNT} `, amount: " 10.00 ", currency: "lkr" });

    expect(a).toBe(b);
  });

  it.each([
    ["the amount", { accountId: ACCOUNT, amount: "11.00", currency: "LKR" }],
    ["the account", { accountId: "00000000-0000-4000-8000-000000000000", amount: "10.00", currency: "LKR" }],
    ["the currency", { accountId: ACCOUNT, amount: "10.00", currency: "USD" }],
  ])("differs when %s differs", (_label, changed) => {
    const original = requestSignature({ accountId: ACCOUNT, amount: "10.00", currency: "LKR" });

    expect(requestSignature(changed)).not.toBe(original);
  });

  it("cannot be forged by moving characters between fields", () => {
    const a = requestSignature({ accountId: "a", amount: "1|2", currency: "LKR" });
    const b = requestSignature({ accountId: "a|1", amount: "2", currency: "LKR" });

    expect(a).not.toBe(b);
  });
});

describe("keyForSubmission", () => {
  it("mints a key when the dialog has none yet", () => {
    const key = keyForSubmission({ current: null, sentWith: null, next: "A", mint: counter() });

    expect(key).toBe("minted-1");
  });

  it("keeps the key for a request that has not been sent yet", () => {
    const mint = counter();

    expect(keyForSubmission({ current: "k1", sentWith: null, next: "A", mint })).toBe("k1");
    expect(mint()).toBe("minted-1");
  });

  it("keeps the key when the same request is sent again - that is a retry, and the key is what makes it safe", () => {
    const mint = counter();

    expect(keyForSubmission({ current: "k1", sentWith: "A", next: "A", mint })).toBe("k1");
    expect(mint()).toBe("minted-1");
  });

  it("mints a new key when the request changed after the key had been used", () => {
    const key = keyForSubmission({ current: "k1", sentWith: "A", next: "B", mint: counter() });

    expect(key).toBe("minted-1");
    expect(key).not.toBe("k1");
  });

  it("walks through a rejection, a correction and a retry of the correction", () => {
    const mint = counter();
    let current: string | null = "opened";
    let sentWith: string | null = null;

    const submit = (request: string) => {
      current = keyForSubmission({ current, sentWith, next: request, mint });
      sentWith = request;
      return current;
    };

    const rejected = submit("600000.00");
    const corrected = submit("1.00");
    const retried = submit("1.00");

    expect(rejected).toBe("opened");
    expect(corrected).not.toBe(rejected);
    expect(retried).toBe(corrected);
  });
});
