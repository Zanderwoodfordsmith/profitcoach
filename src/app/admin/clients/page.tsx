"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AdminClients } from "@/components/clients/AdminClients";
import { AdminClientsOld } from "@/components/clients/AdminClientsOld";
import { clientsVersion } from "@/components/clients/ClientsVersionSwitch";

function Clients() {
  const params = useSearchParams();
  return clientsVersion(params.get("v")) === "old" ? <AdminClientsOld /> : <AdminClients />;
}

export default function AdminClientsPage() {
  return (
    <Suspense fallback={null}>
      <Clients />
    </Suspense>
  );
}
