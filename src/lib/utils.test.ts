/**
 * Money formatting, pinned against the shape the backend actually sends.
 *
 * The backend serialises `BigDecimal` as a JSON number, while forms and
 * request payloads carry strings. Both reach these functions, and a value that
 * renders as `NaN` or an empty cell on a payments table is the kind of defect
 * that gets noticed in a demo rather than in review.
 */
import { describe, expect, it } from "vitest";

import { formatAmount, formatCompactAmount, shortId } from "@/lib/utils";

describe("formatAmount", () => {
  it("formats the JSON numbers the API sends", () => {
    expect(formatAmount(1250.75)).toBe("1,250.75");
    expect(formatAmount(1250.75, "LKR")).toBe("LKR 1,250.75");
  });

  it("formats the strings forms and payloads carry", () => {
    expect(formatAmount("1250.75")).toBe("1,250.75");
    expect(formatAmount("1250.75", "LKR")).toBe("LKR 1,250.75");
  });

  it("always shows two decimal places, so a column lines up", () => {
    expect(formatAmount(1250)).toBe("1,250.00");
    expect(formatAmount("0.5")).toBe("0.50");
  });

  /** A real balance, and not the same case as null. */
  it("formats zero rather than treating it as absent", () => {
    expect(formatAmount(0)).toBe("0.00");
    expect(formatAmount(0, "LKR")).toBe("LKR 0.00");
  });

  it("renders a dash for an absent value", () => {
    expect(formatAmount(null)).toBe("—");
    expect(formatAmount(undefined)).toBe("—");
    expect(formatAmount("")).toBe("—");
  });

  /** Never NaN in a table cell: show what arrived and let it look wrong. */
  it("passes through something it cannot read", () => {
    expect(formatAmount("not-a-number")).toBe("not-a-number");
  });
});

describe("formatCompactAmount", () => {
  it("compacts large values for metric tiles", () => {
    expect(formatCompactAmount(1_200_000)).toBe("1.2M");
    expect(formatCompactAmount("1200000", "LKR")).toBe("LKR 1.2M");
  });

  it("handles zero and absent the same way as formatAmount", () => {
    expect(formatCompactAmount(0)).toBe("0");
    expect(formatCompactAmount(null)).toBe("—");
  });
});

describe("shortId", () => {
  it("shortens a uuid but keeps both ends recognisable", () => {
    expect(shortId("3947d64f-bc1a-4c7a-9908-8b8674c5b3a6")).toBe("3947d64f…b3a6");
  });

  it("leaves something already short alone", () => {
    expect(shortId("abc")).toBe("abc");
  });

  it("renders a dash for an absent id", () => {
    expect(shortId(null)).toBe("—");
  });
});
