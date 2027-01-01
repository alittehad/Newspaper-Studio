import type { ServiceId } from "../services/catalog";

export type SubscriptionStatus = "pending" | "active" | "expired" | "cancelled";

export type ServiceSubscription = {
  id: string;
  userId: string;
  serviceId: ServiceId;
  planId: string;
  status: SubscriptionStatus;
  startAt: string | null;
  endAt: string | null;
  paymentStatus: "unpaid" | "pending-verification" | "verified" | "failed";
  createdAt: string;
};

/** One record belongs to exactly one user and one service. */
export type SubscriptionByService = Partial<Record<ServiceId, ServiceSubscription>>;
