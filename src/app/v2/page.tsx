import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomeV2 } from "@/components/profitCoachV2/HomeV2";
import { v2Mode, v2Robots } from "@/lib/profitCoachV2/mode";

export const metadata: Metadata = {
  title: "The Profit Coach · Find out what's holding your business back",
  description:
    "For owners of businesses doing £1M+. Take the free BOSS Score, see what's holding your business back, and fix it in the right order with a Profit Coach.",
  robots: v2Robots,
};

export default function ProfitCoachV2Page() {
  if (!v2Mode().enabled) notFound();
  return <HomeV2 />;
}
