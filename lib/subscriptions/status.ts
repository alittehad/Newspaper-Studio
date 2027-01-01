import type { ServiceSubscription } from "./types";

export function getSubscriptionDaysLeft(
  subscription: Pick<ServiceSubscription, "status" | "endAt">,
  now = new Date(),
): number | null {
  if (subscription.status !== "active" || !subscription.endAt) return null;
  const remaining = new Date(subscription.endAt).getTime() - now.getTime();
  return Math.max(0, Math.ceil(remaining / 86_400_000));
}

export function isSubscriptionActive(
  subscription: Pick<ServiceSubscription, "status" | "endAt" | "paymentStatus">,
  now = new Date(),
): boolean {
  if (subscription.status !== "active" || subscription.paymentStatus !== "verified" || !subscription.endAt) return false;
  return new Date(subscription.endAt).getTime() > now.getTime();
}
