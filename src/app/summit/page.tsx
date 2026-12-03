import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { summitMode, summitRobots } from "@/lib/summit/mode";
import { SummitV5 } from "@/components/summit/SummitV5";

export const metadata: Metadata = {
  title: "John McCarthy | Summit Business",
  description:
    "John McCarthy helps owners of security firms and other established UK businesses make more profit and work fewer hours.",
  robots: summitRobots,
};

export default function SummitPage() {
  if (!summitMode().enabled) notFound();
  return <SummitV5 />;
}
