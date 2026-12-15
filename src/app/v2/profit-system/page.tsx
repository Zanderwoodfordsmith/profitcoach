import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProfitSystemPage } from "@/components/profitCoachV2/v5/ProfitSystemPage";
import { v2Mode, v2Robots } from "@/lib/profitCoachV2/mode";

export const metadata: Metadata = {
  title: "The Profit System · The Profit Coach",
  description:
    "Score it, plan it, fix it. The BOSS Score shows where the profit leaks, then 50 playbooks fix it in the right order.",
  robots: v2Robots,
};

export default async function ProfitSystemV2Page() {
  if (!v2Mode().enabled) notFound();
  return <ProfitSystemPage />;
}
