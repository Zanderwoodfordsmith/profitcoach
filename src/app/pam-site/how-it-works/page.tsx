import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HowPage } from "@/components/pamSite/v5/HowPage";
import { pamSiteMode, pamSiteRobots } from "@/lib/pamSite/mode";

export const metadata: Metadata = {
  title: "How it works | Pam Woodford, Profit Coach",
  description:
    "Score your business, find the one thing holding your profit back on a Constraint Call, then fix it with a 90-day plan.",
  robots: pamSiteRobots,
};

export default function HowItWorksPage() {
  if (!pamSiteMode().enabled) notFound();
  return <HowPage />;
}
