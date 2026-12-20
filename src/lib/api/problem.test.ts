/**
 * What a user reads when a call fails is decided here, so the order in which
 * the body is consulted is asserted rather than assumed.
 *
 * The case that motivated these tests is a payment the fraud rules refuse: the
 * backend answers 422 with the stored outcome (`{ transactionId, status,
 * message }`, plain JSON) rather than a problem document, and the console used
 * to fall through to "The request could not be completed." — true, and no help.
 */
import { describe, expect, it } from "vitest";

import { ApiError, fallbackMessageFor, messageFromError, toApiError } from "@/lib/api/problem";

function respond(
  status: number,
  body: unknown,
  contentType = "application/problem+json",
  headers: Record<string, string> = {},
): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": contentType, ...headers },
  });
}

describe("toApiError", () => {
  it("uses the detail of a problem document, and keeps its type", async () => {
    const error = await toApiError(
      respond(422, {
        type: "/errors/insufficient-balance",
        title: "Insufficient Balance",
        status: 422,
        detail: "Insufficient balance",
      }),
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(422);
    expect(error.message).toBe("Insufficient balance");
    expect(error.type).toBe("/errors/insufficient-balance");
  });

  it("falls back to the title when there is no detail", async () => {
    const error = await toApiError(respond(409, { title: "Conflict" }));

    expect(error.message).toBe("Conflict");
  });

  /** The regression: a refused payment carries its reason in `message` only. */
  it("shows the reason of a payment the fraud rules refused", async () => {
    const error = await toApiError(
      respond(
        422,
        {
          transactionId: "6c1f7a52-0f0b-4b9c-9a0e-2f4f6c5b8d11",
          status: "REJECTED",
          message: "Payment rejected due to high fraud risk",
        },
        "application/json",
      ),
    );

    expect(error.status).toBe(422);
    expect(error.message).toBe("Payment rejected due to high fraud risk");
    // It is an outcome, not a problem type: nothing in the UI may mistake it
    // for an insufficient balance or a reused key.
    expect(error.type).toBeNull();
    expect(error.problem?.transactionId).toBe("6c1f7a52-0f0b-4b9c-9a0e-2f4f6c5b8d11");
  });

  it("prefers a problem's detail over a message when a body has both", async () => {
    const error = await toApiError(
      respond(422, { detail: "Detail wins", message: "Message loses", title: "Title loses" }),
    );

    expect(error.message).toBe("Detail wins");
  });

  it("prefers a message over a title", async () => {
    const error = await toApiError(respond(422, { message: "Message wins", title: "Title loses" }));

    expect(error.message).toBe("Message wins");
  });

  it("skips fields that are only whitespace", async () => {
    const error = await toApiError(respond(422, { detail: "   ", message: "  \n", title: "Title" }));

    expect(error.message).toBe("Title");
  });

  it("uses the per-status fallback when the body says nothing usable", async () => {
    const empty = await toApiError(new Response(null, { status: 422 }));
    const notJson = await toApiError(respond(502, "<html>Bad gateway</html>", "text/html"));
    const truncated = await toApiError(respond(500, '{"detail": "cut o', "application/problem+json"));

    expect(empty.message).toBe("The request could not be completed.");
    expect(empty.problem).toBeNull();
    expect(notJson.message).toBe(fallbackMessageFor(502));
    expect(truncated.message).toBe(fallbackMessageFor(500));
  });

  it("reads Retry-After from a rate-limited response", async () => {
    const error = await toApiError(
      respond(429, { type: "/errors/rate-limit-exceeded", detail: "Too many requests" }, "application/problem+json", {
        "retry-after": "37",
      }),
    );

    expect(error.isRateLimited).toBe(true);
    expect(error.retryAfterSeconds).toBe(37);
  });

  it("exposes bean-validation field errors from a 400", async () => {
    const error = await toApiError(
      respond(400, { detail: "Validation failed", errors: { amount: "must be greater than 0" } }),
    );

    expect(error.fieldErrors).toEqual({ amount: "must be greater than 0" });
  });
});

describe("messageFromError", () => {
  it("passes an ApiError message through unchanged", async () => {
    const error = await toApiError(respond(422, { message: "Payment rejected due to high fraud risk" }, "application/json"));

    expect(messageFromError(error)).toBe("Payment rejected due to high fraud risk");
  });

  it("never returns an empty string", () => {
    expect(messageFromError(new Error(""))).toBe("Something went wrong. Please try again.");
    expect(messageFromError("boom")).toBe("Something went wrong. Please try again.");
    expect(messageFromError(undefined)).toBe("Something went wrong. Please try again.");
  });
});
