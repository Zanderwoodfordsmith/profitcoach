import { normalizeUnipileProvider, type UnipileConnectProvider } from "@/lib/unipile/providers";
import { newUnipileAccountsOnV2 } from "@/lib/unipile/v2/connect";
import { isUnipileV2AccountId } from "@/lib/unipile/v2/http";

/** Asked for one at a time, in this order. */
const ORDER: UnipileConnectProvider[] = ["LINKEDIN", "GOOGLE", "OUTLOOK", "WHATSAPP", "INSTAGRAM", "MESSENGER"];

/** Never finished connecting, or stopped on purpose. */
const NOT_IN_USE = new Set(["CONNECTING", "STOPPED"]);

/**
 * The account the coach has to sign in to again, for the band at the top. We
 * move everyone we can to v2 before new sign-ins go there, so what is still on
 * v1 after that is only what we can't move without them.
 */
export function signInAgain(
  accounts: Array<{ provider: string | null; status: string | null; unipile_account_id: string | null }>,
  onV2 = newUnipileAccountsOnV2()
): UnipileConnectProvider | null {
  if (!onV2) return null;
  const left = new Set(
    accounts
      .filter((a) => a.unipile_account_id && !isUnipileV2AccountId(a.unipile_account_id))
      .filter((a) => !NOT_IN_USE.has((a.status || "").toUpperCase()))
      .map((a) => normalizeUnipileProvider(a.provider))
  );
  return ORDER.find((provider) => left.has(provider)) ?? null;
}
