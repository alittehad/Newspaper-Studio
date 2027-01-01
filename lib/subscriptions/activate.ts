import type { ServiceId } from "../services/catalog";
import type { ServiceSubscription } from "./types";
import { calculateSubscriptionExtension } from "./extend";

export type VerifiedPurchase = {
  verified: boolean;
  userId: string;
  serviceId: ServiceId;
  planId: string;
  durationDays: number;
  paymentReference: string;
};

export type SubscriptionActivationResult = {
  subscription: ServiceSubscription;
  carriedForwardDays: number;
  addedDays: number;
  totalDaysFromNow: number;
};

/**
 * Creates/renews exactly one user's subscription for exactly one service.
 *
 * IMPORTANT: Call only from a trusted server after independently verifying
 * the payment with the payment provider or an administrator. Never call this
 * directly from an untrusted browser request.
 *
 * The caller must load the existing record for the SAME userId + serviceId
 * and persist the returned subscription transactionally in the database.
 */
export function prepareVerifiedSubscriptionActivation(
  purchase: VerifiedPurchase,
  existing: ServiceSubscription | null,
  now = new Date(),
): SubscriptionActivationResult {
  if (!purchase.verified) {
    throw new Error("Payment has not been verified.");
  }
  if (!purchase.userId.trim() || !purchase.planId.trim() || !purchase.paymentReference.trim()) {
    throw new Error("Missing purchase identity or payment reference.");
  }
  if (existing && (existing.userId !== purchase.userId || existing.serviceId !== purchase.serviceId)) {
    throw new Error("Existing subscription does not belong to this user and service.");
  }

  const extension = calculateSubscriptionExtension({
    existingEndAt: existing?.endAt,
    durationDays: purchase.durationDays,
    now,
  });

  const subscription: ServiceSubscription = {
    id: existing?.id ?? `${purchase.userId}:${purchase.serviceId}`,
    userId: purchase.userId,
    serviceId: purchase.serviceId,
    planId: purchase.planId,
    status: "active",
    startAt: extension.startAt,
    endAt: extension.endAt,
    paymentStatus: "verified",
    createdAt: existing?.createdAt ?? now.toISOString(),
  };

  return {
    subscription,
    carriedForwardDays: extension.carriedForwardDays,
    addedDays: extension.addedDays,
    totalDaysFromNow: extension.totalDaysFromNow,
  };
}
