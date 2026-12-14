import type { Metadata } from "next";

import { JoinCheckoutElementsPage } from "@/components/join/JoinCheckoutElementsPage";
import { DEPOSIT_OFFERS } from "@/config/depositOffers";
import { getStripePublishableKey } from "@/lib/stripePublishableKey";

export const metadata: Metadata = {
  title: "Deposit | Business Coach Academy",
  description: "Business Coach Academy deposit of £500.",
  robots: { index: false, follow: false },
};

export default function JoinDeposit500Page() {
  return (
    <JoinCheckoutElementsPage
      offer={DEPOSIT_OFFERS["deposit-500"]}
      publishableKey={getStripePublishableKey()}
      checkoutPath="/api/join/deposit"
    />
  );
}
