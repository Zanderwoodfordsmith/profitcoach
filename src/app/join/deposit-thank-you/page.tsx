import type { Metadata } from "next";
import Image from "next/image";

import { BCA_BUSINESS_CONTACT } from "@/config/businessContact";
import {
  DEPOSIT_OFFERS,
  isDepositCheckout,
  isDepositOfferSlug,
} from "@/config/depositOffers";
import { figtree } from "@/fonts";
import { stripeServer } from "@/lib/stripeServer";

export const metadata: Metadata = {
  title: "Thank you | Business Coach Academy",
  description: "Your Business Coach Academy deposit.",
  robots: { index: false, follow: false },
};

const BCA_CASE_STUDIES = "https://www.businesscoachacademy.com/case-studies";

/** Names, roles and results as published on the BCA website's case studies. */
const CASE_STUDIES = [
  {
    slug: "ashley-maile",
    name: "Ashley Maile",
    role: "Former managing director, PEME Engineering",
    result: "£500,000 a year from 14 clients. Never lost one",
  },
  {
    slug: "james-baker",
    name: "James Baker",
    role: "Former managing director, JCB",
    result: "Three clients in under three weeks",
  },
  {
    slug: "allison-hogg",
    name: "Allison Hogg",
    role: "Former UK and Ireland general manager, Napp",
    result: "Two value sessions, two clients signed",
  },
];

type Deposit = {
  /** False when they came back from their bank without paying. */
  paid: boolean;
  firstName: string;
  amount: string | null;
  retryHref: string;
};

async function loadDeposit(sessionId: string | undefined): Promise<Deposit | null> {
  if (!sessionId?.startsWith("cs_")) return null;
  try {
    const session = await stripeServer.checkout.sessions.retrieve(sessionId);
    if (!isDepositCheckout(session)) return null;
    const slug = session.metadata?.deposit_offer;
    const offer = isDepositOfferSlug(slug) ? DEPOSIT_OFFERS[slug] : null;
    return {
      paid: session.status === "complete",
      firstName: session.customer_details?.name?.trim().split(/\s+/)[0] ?? "",
      amount: offer?.amountLabel ?? null,
      retryHref: `/join/${offer?.slug ?? "deposit-250"}`,
    };
  } catch (error) {
    console.error("deposit thank-you: could not load the session:", error);
    return null;
  }
}

export default async function DepositThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string | string[] }>;
}) {
  const { session_id } = await searchParams;
  const deposit = await loadDeposit(
    Array.isArray(session_id) ? session_id[0] : session_id
  );
  const unpaid = deposit?.paid === false;

  return (
    <main
      className={`${figtree.className} min-h-screen bg-[#f6f8fb] text-[#0d1f31]`}
    >
      <section className="bg-[linear-gradient(170deg,#1765ab_0%,#0b4d88_38%,#083764_72%,#05264a_100%)] px-6 pb-16 pt-10 text-center text-white sm:pb-20">
        <Image
          src="/join/BCA-Logo-White.svg"
          alt="Business Coach Academy"
          width={180}
          height={48}
          className="mx-auto h-auto w-[168px]"
          priority
          unoptimized
        />
        <h1 className="mx-auto mt-14 max-w-3xl text-balance text-[2.25rem] leading-[1.1] tracking-tight sm:text-[3.25rem]">
          {unpaid ? (
            <>
              <span className="block font-light text-white/80">
                That payment didn&apos;t go through.
              </span>
              <span className="block font-bold">No money was taken.</span>
            </>
          ) : (
            <>
              <span className="block font-light text-white/80">
                Thank you{deposit?.firstName ? `, ${deposit.firstName}` : ""}.
              </span>
              <span className="block font-bold">Your deposit is in.</span>
            </>
          )}
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-pretty text-[17px] leading-relaxed text-white/80 sm:text-[19px]">
          {unpaid
            ? "You can try again, or use a different card."
            : `We've got your ${deposit?.amount ? `${deposit.amount} ` : ""}deposit, and it holds your place at Business Coach Academy. We'll sort out the rest together on our next call.`}
        </p>
        {unpaid ? (
          <a
            href={deposit.retryHref}
            className="mt-8 inline-flex rounded-full bg-white px-7 py-3.5 text-[16px] font-semibold text-[#0c5290] hover:bg-white/90"
          >
            Try again
          </a>
        ) : null}
        <p className="mt-8 text-[15px] text-white/75">
          Any questions?{" "}
          <a
            href={BCA_BUSINESS_CONTACT.whatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-white underline underline-offset-4"
          >
            WhatsApp us
          </a>{" "}
          or call{" "}
          <a
            href={BCA_BUSINESS_CONTACT.phoneTelHref}
            className="whitespace-nowrap font-semibold text-white underline underline-offset-4"
          >
            {BCA_BUSINESS_CONTACT.phoneDisplay}
          </a>
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
        <h2 className="text-balance text-center text-[1.75rem] leading-tight tracking-tight sm:text-[2.375rem]">
          <span className="block font-light text-[#5b6b80]">
            While you&apos;re here,
          </span>
          <span className="block font-bold">meet some of our members</span>
        </h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {CASE_STUDIES.map((story) => (
            <a
              key={story.slug}
              href={`${BCA_CASE_STUDIES}/${story.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col overflow-hidden rounded-lg bg-white shadow-[0_1px_2px_rgba(13,31,49,0.06),0_8px_24px_rgba(13,31,49,0.06)] transition hover:shadow-[0_2px_4px_rgba(13,31,49,0.08),0_14px_36px_rgba(13,31,49,0.12)]"
            >
              <div className="relative aspect-[4/3] bg-[#dce4ec]">
                <Image
                  src={`/join/${story.slug}.jpg`}
                  alt={story.name}
                  fill
                  sizes="(min-width: 768px) 360px, 100vw"
                  className="object-cover object-top"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-balance text-[20px] font-bold leading-snug">
                  {story.result}
                </p>
                <p className="mt-3 text-[16px] font-semibold">{story.name}</p>
                <p className="text-[15px] text-[#5b6b80]">{story.role}</p>
                <p className="mt-auto pt-5 text-[15px] font-semibold text-[#0c5290] group-hover:underline">
                  Read {story.name.split(" ")[0]}&apos;s story
                </p>
              </div>
            </a>
          ))}
        </div>
        <p className="mt-10 text-center">
          <a
            href={BCA_CASE_STUDIES}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex rounded-full bg-[#0c5290] px-7 py-3.5 text-[16px] font-semibold text-white hover:bg-[#0a467b]"
          >
            See all the case studies
          </a>
        </p>
      </section>
    </main>
  );
}
