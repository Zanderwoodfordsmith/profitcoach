import { NextResponse } from "next/server";
import { recordConnectedAccount } from "@/lib/unipile/accountConnected";

/**
 * Unipile hosted-auth notify webhook.
 * Coach: `name` = coach UUID → linkedin_outreach_accounts.
 * Support: `name` = platform-support[:adminUuid] → platform_unipile_accounts only.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;

  const name = String(body.name || body.Name || "").trim();
  const accountId = String(
    body.account_id || body.AccountStatus || body.id || ""
  ).trim();

  const nested = body.account as Record<string, unknown> | undefined;
  const unipileAccountId =
    accountId ||
    String(nested?.id || body.AccountId || "").trim();

  if (!name || !unipileAccountId) {
    console.warn("unipile notify missing name/account", {
      keys: Object.keys(body),
    });
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    const done = await recordConnectedAccount({ name, unipileAccountId, request });
    return NextResponse.json({ ok: true, ...done });
  } catch (err) {
    console.error("unipile notify:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Notify failed" },
      { status: 500 }
    );
  }
}
