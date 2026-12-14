import { NextResponse } from "next/server";
import Stripe from "stripe";

import { isDepositCheckout } from "@/config/depositOffers";
import {
  linkStripeCustomerToCoach,
  syncCoachMembershipFromSubscription,
} from "@/lib/membership/syncFromStripe";
import {
  paymentIntentIdFromInvoice,
  subscriptionIdFromInvoice,
} from "@/lib/stripeInvoicePayment";
import {
  loadCoachDirectory,
  upsertCoachPaymentFromStripe,
  type CoachDirectory,
} from "@/lib/stripePaymentsSync";
import { stripeServer } from "@/lib/stripeServer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? "";

function coalesceEmail(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const trimmed = value?.trim().toLowerCase();
    if (trimmed) return trimmed;
  }
  return null;
}

async function directoryWithCoach(
  directory: CoachDirectory,
  coachId: string | null
): Promise<CoachDirectory> {
  if (!coachId || directory.coachById.has(coachId)) return directory;
  return loadCoachDirectory(supabaseAdmin);
}

async function coachIdFromSubscriptionOrCustomer(input: {
  subscriptionId: string | null;
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null;
}): Promise<string | null> {
  if (input.subscriptionId) {
    try {
      const subscription = await stripeServer.subscriptions.retrieve(input.subscriptionId);
      const fromSub = subscription.metadata?.coach_id?.trim();
      if (fromSub) return fromSub;
    } catch {
      // fall through to the customer
    }
  }

  const customerId =
    typeof input.customer === "string"
      ? input.customer
      : input.customer && !input.customer.deleted
        ? input.customer.id
        : null;
  if (!customerId) return null;

  try {
    const customer = await stripeServer.customers.retrieve(customerId);
    if (customer.deleted) return null;
    return customer.metadata?.coach_id?.trim() || null;
  } catch {
    return null;
  }
}

async function customerEmailFromStripe(
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null
): Promise<string | null> {
  if (!customer) return null;
  if (typeof customer === "string") {
    try {
      const fetched = await stripeServer.customers.retrieve(customer);
      if (fetched.deleted) return null;
      return coalesceEmail(fetched.email);
    } catch {
      return null;
    }
  }
  if (customer.deleted) return null;
  return coalesceEmail(customer.email);
}

export async function POST(request: Request) {
  if (!process.env.STRIPE_SECRET_KEY || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook env is not configured." },
      { status: 500 }
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature header." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const body = await request.text();
    event = stripeServer.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    console.error("stripe webhook signature verification failed:", error);
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  try {
    const directory = await loadCoachDirectory(supabaseAdmin);

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const customerEmail = coalesceEmail(
          session.customer_details?.email,
          session.customer_email
        );
        const coachId =
          typeof session.metadata?.coach_id === "string"
            ? session.metadata.coach_id
            : null;

        // Guest (and any) paid checkout: ensure coach account exists before membership sync.
        // A deposit only holds a place, so it never opens an account.
        if (!isDepositCheckout(session)) {
          try {
            const { provisionCoachFromCheckoutSession } = await import(
              "@/lib/membership/provisionFromCheckout"
            );
            await provisionCoachFromCheckoutSession({
              sessionId: session.id,
              includeLoginToken: false,
            });
          } catch (provisionError) {
            console.error(
              "stripe webhook provision from checkout failed:",
              provisionError
            );
          }
        }

        if (session.mode === "subscription" && session.subscription) {
          const subscriptionId =
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription.id;

          const subscription =
            await stripeServer.subscriptions.retrieve(subscriptionId);

          if (coachId && session.customer) {
            const customerId =
              typeof session.customer === "string"
                ? session.customer
                : session.customer.id;
            await linkStripeCustomerToCoach(supabaseAdmin, coachId, customerId);
          }

          await syncCoachMembershipFromSubscription(
            supabaseAdmin,
            subscription,
            customerEmail
          );
        }

        const amountCents = session.amount_total ?? 0;
        if (customerEmail && amountCents > 0) {
          // Provision creates the coach after the directory was loaded.
          // Subscription checkouts also have no PaymentIntent on the session —
          // the charge lives on the invoice, which invoice.paid already recorded.
          let metadataCoachId = coachId;
          let paymentIntentId =
            typeof session.payment_intent === "string"
              ? session.payment_intent
              : session.payment_intent?.id ?? null;
          let invoiceId =
            typeof session.invoice === "string"
              ? session.invoice
              : session.invoice?.id ?? null;
          let paidAtSeconds = session.created ?? Math.floor(Date.now() / 1000);

          try {
            const fresh = await stripeServer.checkout.sessions.retrieve(session.id, {
              expand: ["invoice", "payment_intent"],
            });
            if (typeof fresh.metadata?.coach_id === "string") {
              metadataCoachId = fresh.metadata.coach_id;
            }
            paymentIntentId =
              typeof fresh.payment_intent === "string"
                ? fresh.payment_intent
                : fresh.payment_intent?.id ?? paymentIntentId;
            invoiceId =
              typeof fresh.invoice === "string"
                ? fresh.invoice
                : fresh.invoice?.id ?? invoiceId;

            if (invoiceId) {
              const invoice =
                typeof fresh.invoice === "object" && fresh.invoice
                  ? fresh.invoice
                  : await stripeServer.invoices.retrieve(invoiceId, {
                      expand: ["payments.data.payment.payment_intent"],
                    });
              paymentIntentId = paymentIntentIdFromInvoice(invoice) ?? paymentIntentId;
              paidAtSeconds =
                invoice.status_transitions?.paid_at ?? invoice.created ?? paidAtSeconds;
            }
          } catch (error) {
            console.warn("stripe webhook: checkout payment lookup failed:", error);
          }

          const paymentDirectory = await directoryWithCoach(directory, metadataCoachId);

          await upsertCoachPaymentFromStripe(supabaseAdmin, paymentDirectory, {
            stripePaymentIntentId: paymentIntentId,
            stripeCheckoutSessionId: session.id,
            stripeInvoiceId: invoiceId,
            customerEmail,
            amountCents,
            currency: session.currency ?? "gbp",
            status: "succeeded",
            paidAtIso: new Date(paidAtSeconds * 1000).toISOString(),
            metadataCoachId,
            notes: "synced via checkout.session.completed",
          });
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        let subscription = event.data.object as Stripe.Subscription;
        if (event.type === "customer.subscription.created") {
          try {
            const { ensureProgrammeJoinLimitedPayments } = await import(
              "@/lib/membership/ensureProgrammeJoinLimitedPayments"
            );
            subscription =
              await ensureProgrammeJoinLimitedPayments(subscription);
          } catch (error) {
            console.warn(
              "stripe webhook: limited payment plan cancel_at failed:",
              error
            );
          }
        }
        const customerEmail = await customerEmailFromStripe(subscription.customer);
        await syncCoachMembershipFromSubscription(
          supabaseAdmin,
          subscription,
          customerEmail
        );
        break;
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerEmail = coalesceEmail(invoice.customer_email);
        if (!customerEmail) break;

        const amountCents =
          event.type === "invoice.paid"
            ? invoice.amount_paid
            : invoice.amount_due;
        if (!amountCents || amountCents <= 0) break;

        const paidAt = new Date(
          (invoice.status_transitions?.paid_at ??
            invoice.created ??
            Math.floor(Date.now() / 1000)) * 1000
        );

        const subscriptionIdForCoach = subscriptionIdFromInvoice(invoice);
        const metadataCoachId = await coachIdFromSubscriptionOrCustomer({
          subscriptionId: subscriptionIdForCoach,
          customer: invoice.customer,
        });
        const paymentDirectory = await directoryWithCoach(directory, metadataCoachId);

        await upsertCoachPaymentFromStripe(supabaseAdmin, paymentDirectory, {
          stripePaymentIntentId: paymentIntentIdFromInvoice(invoice),
          stripeCheckoutSessionId: null,
          stripeInvoiceId: invoice.id,
          customerEmail,
          amountCents,
          currency: invoice.currency ?? "gbp",
          status: event.type === "invoice.paid" ? "succeeded" : "failed",
          paidAtIso: paidAt.toISOString(),
          metadataCoachId,
          notes: `synced via ${event.type}`,
        });

        if (subscriptionIdForCoach) {
          const subscriptionId = subscriptionIdForCoach;
          const subscription =
            await stripeServer.subscriptions.retrieve(subscriptionId);
          await syncCoachMembershipFromSubscription(
            supabaseAdmin,
            subscription,
            customerEmail
          );
        }
        break;
      }
      case "payment_intent.succeeded":
      case "payment_intent.payment_failed": {
        const intent = event.data.object as Stripe.PaymentIntent;
        const customerEmail = coalesceEmail(
          intent.receipt_email,
          intent.latest_charge && typeof intent.latest_charge !== "string"
            ? intent.latest_charge.billing_details?.email
            : null
        );
        if (!customerEmail) break;
        const amountCents =
          event.type === "payment_intent.succeeded"
            ? intent.amount_received || intent.amount
            : intent.amount;
        if (!amountCents || amountCents <= 0) break;
        const paidAt = new Date((intent.created ?? Math.floor(Date.now() / 1000)) * 1000);

        await upsertCoachPaymentFromStripe(supabaseAdmin, directory, {
          stripePaymentIntentId: intent.id,
          stripeCheckoutSessionId: null,
          customerEmail,
          amountCents,
          currency: intent.currency,
          status: event.type === "payment_intent.succeeded" ? "succeeded" : "failed",
          paidAtIso: paidAt.toISOString(),
          metadataCoachId:
            typeof intent.metadata?.coach_id === "string" ? intent.metadata.coach_id : null,
          notes: `synced via ${event.type}`,
        });
        break;
      }
      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        const customerEmail = coalesceEmail(
          charge.billing_details?.email,
          charge.receipt_email
        );
        if (!customerEmail) break;
        const refundedAmount = charge.amount_refunded || charge.amount;
        if (!refundedAmount || refundedAmount <= 0) break;
        const refundedAt = new Date((charge.created ?? Math.floor(Date.now() / 1000)) * 1000);

        await upsertCoachPaymentFromStripe(supabaseAdmin, directory, {
          stripePaymentIntentId:
            typeof charge.payment_intent === "string"
              ? charge.payment_intent
              : charge.payment_intent?.id ?? null,
          stripeCheckoutSessionId: null,
          customerEmail,
          amountCents: refundedAmount,
          currency: charge.currency,
          status: "refunded",
          paidAtIso: refundedAt.toISOString(),
          metadataCoachId:
            typeof charge.metadata?.coach_id === "string" ? charge.metadata.coach_id : null,
          notes: "synced via charge.refunded",
        });
        break;
      }
      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("stripe webhook processing error:", error);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
