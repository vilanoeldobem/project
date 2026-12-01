/**
 * The provider-status mapping shared by donations and skin purchases. Kept out of `donations.ts` so
 * `skin-purchases.ts` does not import the module that handles its webhook (no runtime cycle).
 */
import type { DonationStatus } from "@vila/shared/donations/contract";

/** Map the provider's charge status onto the local state machine. */
export function chargeStatus(raw: string): DonationStatus {
  switch (raw.toUpperCase()) {
    case "PAID":
    case "COMPLETED":
      return "paid";
    case "REFUNDED":
      return "refunded";
    case "UNDER_DISPUTE":
    case "DISPUTED":
      return "under_dispute";
    case "EXPIRED":
      return "expired";
    case "CANCELLED":
    case "CANCELED":
      return "cancelled";
    default:
      return "pending";
  }
}
