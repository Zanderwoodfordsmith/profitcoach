import { NextResponse } from "next/server";

import { DEPOSIT_OFFERS, isDepositOfferSlug } from "@/config/depositOffers";

/**
 * POST /api/join/deposit
 * Body: { offer: DepositOfferSlug }
 *
 * Creates a one-time Checkout Session with ui_mode=elements for the
 * /join/deposit-* pages.
 */
export async function POST(request: Request) {
  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { error: "Payment isn't available right now. Please try again shortly, or message us." },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    offer?: unknown;
  } | null;

  if (!isDepositOfferSlug(body?.offer)) {
    return NextResponse.json({ error: "Unknown deposit." }, { status: 400 });
  }

  const offer = DEPOSIT_OFFERS[body.offer];

  try {
    const { createDepositCheckoutSession } = await import(
      "@/lib/membership/checkout"
    );
    const result = await createDepositCheckoutSession({ offer, request });
    return NextResponse.json({ ...result, priceId: offer.priceId });
  } catch (error) {
    console.error("deposit checkout error:", error);
    return NextResponse.json(
      { error: "Could not start checkout." },
      { status: 500 }
    );
  }
}
