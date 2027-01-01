/**
 * Extends one service's subscription without losing its unused time.
 *
 * Rules:
 * - Only call after the new purchase/payment has been verified server-side.
 * - If the existing subscription is still active, add the new duration after
 *   its current end date.
 * - If it is expired or missing, start the new duration from now.
 * - This helper is for one user + one service record only. Never use another
 *   service's expiry date.
 */
export type ExtendSubscriptionInput = {
  existingEndAt?: string | null;
  durationDays: number;
  now?: Date;
};

export type ExtendedSubscriptionDates = {
  startAt: string;
  endAt: string;
  carriedForwardDays: number;
  addedDays: number;
  totalDaysFromNow: number;
};

export function calculateSubscriptionExtension({
  existingEndAt,
  durationDays,
  now = new Date(),
}: ExtendSubscriptionInput): ExtendedSubscriptionDates {
  if (!Number.isInteger(durationDays) || durationDays <= 0) {
    throw new Error("durationDays must be a positive whole number.");
  }

  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) {
    throw new Error("now must be a valid date.");
  }

  const existingEndMs = existingEndAt ? new Date(existingEndAt).getTime() : NaN;
  const hasRemainingTime = Number.isFinite(existingEndMs) && existingEndMs > nowMs;

  const startMs = hasRemainingTime ? existingEndMs : nowMs;
  const carriedForwardDays = hasRemainingTime
    ? Math.ceil((existingEndMs - nowMs) / 86_400_000)
    : 0;
  const endMs = startMs + durationDays * 86_400_000;

  return {
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    carriedForwardDays,
    addedDays: durationDays,
    totalDaysFromNow: Math.ceil((endMs - nowMs) / 86_400_000),
  };
}
