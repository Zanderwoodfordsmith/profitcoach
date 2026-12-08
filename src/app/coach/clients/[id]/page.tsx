"use client";

import { Suspense, use } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ClientPage } from "@/components/clients/ClientPage";
import { ClientPageOld } from "@/components/clients/ClientPageOld";
import { clientsVersion } from "@/components/clients/ClientsVersionSwitch";
import { CoachClientHubGate } from "@/components/coach/CoachClientHubGate";

type PageProps = {
  params: Promise<{ id: string }>;
};

/** Also Admin's client page (app/admin/clients/[id] re-exports it). */
function Client({ id }: { id: string }) {
  const admin = (usePathname() ?? "").startsWith("/admin");
  const params = useSearchParams();
  // Admins can open any client, whoever they are viewing as.
  if (!admin) {
    return (
      <CoachClientHubGate>
        <ClientPage key={id} contactId={id} />
      </CoachClientHubGate>
    );
  }
  return clientsVersion(params.get("v")) === "old" ? <ClientPageOld contactId={id} /> : <ClientPage key={id} contactId={id} />;
}

export default function ClientRoutePage({ params }: PageProps) {
  const { id } = use(params);
  return (
    <Suspense fallback={null}>
      <Client id={id} />
    </Suspense>
  );
}
