import { NextResponse } from "next/server";
import { getAppBaseUrl } from "@/lib/appBaseUrl";
import { recordConnectedAccount } from "@/lib/unipile/accountConnected";
import { readConnectState } from "@/lib/unipile/v2/connect";
import { isUnipileV2AccountId } from "@/lib/unipile/v2/http";

export const maxDuration = 60;

/** Unipile v2 sends people back here after they connect an account. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const base = getAppBaseUrl(request);
  const state = readConnectState(query.get("state"));
  if (!state) return NextResponse.redirect(base);
  const failed = NextResponse.redirect(state.failed || base);

  const accountId = query.get("account_id")?.trim() ?? "";
  if (query.get("error_type") || !isUnipileV2AccountId(accountId)) {
    console.warn("unipile v2 connect failed:", query.get("error_type"), query.get("error_detail"));
    return failed;
  }
  try {
    await recordConnectedAccount({ name: state.name, unipileAccountId: accountId, request });
    return NextResponse.redirect(state.ok || base);
  } catch (err) {
    console.error("unipile v2 connect:", err instanceof Error ? err.message : err);
    return failed;
  }
}
