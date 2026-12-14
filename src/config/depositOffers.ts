import type { CheckoutOfferDisplay } from "@/config/programmeJoinOffers";

/**
 * Deposit checkout pages (/join/deposit-250 and /join/deposit-500), sent by closers.
 * Own Stripe product (prod_VoDHNaqmkQ502d), separate from the programme, because
 * a deposit must never open a coach account. See isDepositCheckout.
 */
export const DEPOSIT_PRODUCT_TAG = "bca_deposit";

export type DepositOfferSlug = "deposit-250" | "deposit-500";

export type DepositOffer = CheckoutOfferDisplay & { slug: DepositOfferSlug };

function depositOffer(
  slug: DepositOfferSlug,
  amount: string,
  priceId: string
): DepositOffer {
  return {
    slug,
    priceId,
    title: "One payment",
    headline: "Business Coach Academy deposit",
    amountLabel: amount,
    todayAmountLabel: amount,
    futureAmountLabel: null,
    totalAmountLabel: amount,
    totalLabel: "One payment today",
    paymentCount: 1,
    futurePaymentsDetail: null,
    scheduleNote: "",
    ctaLabel: `Pay ${amount} deposit`,
    bullets: [],
    checkoutSubmitMessage: "",
    defaultCountry: "GB",
  };
}

export const DEPOSIT_OFFERS: Record<DepositOfferSlug, DepositOffer> = {
  "deposit-250": depositOffer(
    "deposit-250",
    "£250",
    "price_1UmarIEz5QxIrr4nqgtmoHMV"
  ),
  "deposit-500": depositOffer(
    "deposit-500",
    "£500",
    "price_1UmarJEz5QxIrr4nP5Cn8F1e"
  ),
};

export function isDepositOfferSlug(value: unknown): value is DepositOfferSlug {
  return typeof value === "string" && Object.hasOwn(DEPOSIT_OFFERS, value);
}

/** A deposit only holds a place: no coach account, no programme access. */
export function isDepositCheckout(session: {
  metadata?: Record<string, string> | null;
}): boolean {
  return session.metadata?.product === DEPOSIT_PRODUCT_TAG;
}
