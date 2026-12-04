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

const LIST_RETURN_KEY = "prospects:list-return:";

/** Remember the Pipeline list's address (with ?page=) so a record's Return goes back to it. */
export function rememberProspectsListUrl(listPath: string, href: string): void {
  try {
    window.sessionStorage.setItem(LIST_RETURN_KEY + listPath, href);
  } catch {
    // ignore
  }
}

/** The Pipeline list's last address, or the list path itself. */
export function prospectsListReturnHref(listPath: string): string {
  try {
    const stored = window.sessionStorage.getItem(LIST_RETURN_KEY + listPath);
    if (stored && stored.startsWith(listPath)) return stored;
  } catch {
    // ignore
  }
  return listPath;
}
