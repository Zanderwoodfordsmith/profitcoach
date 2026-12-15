import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pamSiteMode, pamSiteRobots } from "@/lib/pamSite/mode";
import { PamSite } from "@/components/pamSite/PamSite";

export const metadata: Metadata = {
  title: "Pam Woodford | Profit Coach for Construction and Trades",
  description:
    "Pam Woodford helps owners of construction and trades businesses keep more of what they earn and stop sorting everything themselves.",
  robots: pamSiteRobots,
};

export default function PamSitePage() {
  if (!pamSiteMode().enabled) notFound();
  return <PamSite />;
}
