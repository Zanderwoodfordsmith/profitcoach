/** App path for a prospect's workspace (client-safe). */
export function prospectWorkspacePath(
  contactId: string,
  options?: { admin?: boolean }
): string {
  const base = options?.admin
    ? `/admin/pipeline/${encodeURIComponent(contactId)}`
    : `/coach/pipeline/${encodeURIComponent(contactId)}`;
  return base;
}
