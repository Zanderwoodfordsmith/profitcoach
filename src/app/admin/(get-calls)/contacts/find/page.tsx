"use client";

import { FindLeadsPage } from "@/components/findLeads/FindLeadsPage";
import { useRequireAdminRole } from "@/hooks/useRequireAdminRole";

export default function AdminFindLeadsPage() {
  const { allowed } = useRequireAdminRole("/coach/contacts");
  if (!allowed) return null;
  return <FindLeadsPage />;
}
