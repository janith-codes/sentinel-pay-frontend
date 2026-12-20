/**
 * Which `Idempotency-Key` a payment submission carries.
 *
 * A key is a promise that ONE request is executed once. The backend records the outcome of a
 * request against its key - a completed payment and a fraud rejection alike - and from then on
 * answers that key with the recorded outcome. A different request arriving under the same key is
 * refused (422, `/errors/idempotency-key-reused`) rather than answered with the first request's
 * result, because that would report a payment this request never made.
 *
 * So the key belongs to the *content* of the request, not to the dialog it was typed into:
 *
 * - sending the same request again (a retry after a timeout, a double click) must reuse the key,
 *   which is what makes the retry safe;
 * - sending a changed request (the user corrected the amount after a rejection, without closing
 *   the dialog) is a new payment and needs a new key. Reusing the old one would either replay the
 *   old outcome or be refused, and in both cases the corrected payment could never be made.
 */

export interface PaymentRequestValues {
  accountId: string;
  amount: string;
  currency: string;
}

/**
 * What makes two submissions "the same request": the three fields the backend fingerprints.
 *
 * Compared as submitted, after the form schema has trimmed them. `10` and `10.00` count as
 * different here although the backend would treat them as equal; the cost of that conservatism is
 * a fresh key for what the user typed differently on purpose, which is a deliberate edit and not a
 * retry.
 */
export function requestSignature(values: PaymentRequestValues): string {
  return JSON.stringify([
    values.accountId.trim(),
    values.amount.trim(),
    values.currency.trim().toUpperCase(),
  ]);
}

/**
 * The key to send with the next submission.
 *
 * @param current the key the dialog holds, or `null` before one exists
 * @param sentWith the signature of the request `current` has already been sent with, or `null`
 *   if it has not been sent yet
 * @param next the signature of the request about to be sent
 * @param mint produces a fresh key
 */
export function keyForSubmission({
  current,
  sentWith,
  next,
  mint,
}: {
  current: string | null;
  sentWith: string | null;
  next: string;
  mint: () => string;
}): string {
  if (current === null) return mint();
  if (sentWith !== null && sentWith !== next) return mint();
  return current;
}
