"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { AddClientComposer } from "@/components/clients/AddClientComposer";
import { BestClientsCard } from "@/components/clients/BestClientsCard";
import { ClientBulkImport } from "@/components/clients/ClientBulkImport";
import { ClientsList } from "@/components/clients/ClientsList";
import { buttonClass } from "@/components/ui/Button";
import { clientWorkspacePath } from "@/lib/clientCoaching/defaults";
import type { RosterClientRow } from "@/lib/clientRoster/load";

/** A coach's own Clients list: the shared list, with adding one or many on top and their best clients underneath. */
export function CoachClients({
  clients,
  authHeaders,
  onChanged,
}: {
  clients: RosterClientRow[];
  authHeaders: () => Promise<Record<string, string> | null>;
  onChanged: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<"one" | "many" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function added(contactId: string, problem?: string) {
    if (!problem) {
      router.push(clientWorkspacePath(contactId));
      return;
    }
    setNotice(problem);
    setOpen(null);
    onChanged();
  }

  const bulk = open === "many" ? <ClientBulkImport authHeaders={authHeaders} onDone={onChanged} onClose={() => setOpen(null)} /> : null;

  if (!clients.length) {
    return (
      <div className="flex flex-col gap-4 pt-6">
        {bulk ?? <AddClientComposer prominent authHeaders={authHeaders} onReady={added} />}
        {bulk ? null : (
          <button type="button" data-tour="clients-add-many" onClick={() => setOpen("many")} className={buttonClass("quiet", "small", "self-start")}>
            Got several? Paste them in from a sheet
          </button>
        )}
      </div>
    );
  }

  return (
    <ClientsList
      clients={clients}
      actions={
        open ? null : (
          <>
            <button type="button" data-tour="clients-add-many" onClick={() => setOpen("many")} className={buttonClass("second", "small", "scroll-mt-20")}>
              Add many
            </button>
            <button type="button" data-tour="clients-add" onClick={() => setOpen("one")} className={buttonClass("main", "small", "scroll-mt-20")}>
              <Plus className="size-4" aria-hidden />
              Add client
            </button>
          </>
        )
      }
      panel={
        bulk || open === "one" || notice ? (
          <div className="flex flex-col gap-3">
            {notice ? (
              <p role="alert" className="text-ui text-rose-700">
                {notice}
              </p>
            ) : null}
            {bulk}
            {open === "one" ? <AddClientComposer prominent={false} authHeaders={authHeaders} onClose={() => setOpen(null)} onReady={added} /> : null}
          </div>
        ) : null
      }
      footer={<BestClientsCard authHeaders={authHeaders} refreshKey={String(clients.length)} />}
    />
  );
}
