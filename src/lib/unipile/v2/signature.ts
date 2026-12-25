import { createHmac, timingSafeEqual } from "crypto";

const MAX_AGE_SECONDS = 5 * 60;

/** `unipile-signature: t=<seconds>,v0=<hex>`, the hex being an HMAC of `t.body`. */
export function isSignedByUnipile(input: {
  header: string | null;
  rawBody: string;
  secret: string;
  now?: number;
}): boolean {
  const parts = (input.header ?? "").split(",").map((p) => p.trim());
  const value = (key: string) => parts.find((p) => p.startsWith(`${key}=`))?.slice(key.length + 1);
  const t = value("t");
  const given = value("v0");
  if (!input.secret || !t || !given) return false;
  // Replaying an old, real event later must not work either.
  const sent = Number(t) > 1e12 ? Number(t) / 1000 : Number(t);
  if (!(Math.abs((input.now ?? Date.now()) / 1000 - sent) <= MAX_AGE_SECONDS)) return false;
  const expected = Buffer.from(
    createHmac("sha256", input.secret).update(`${t}.${input.rawBody}`).digest("hex")
  );
  const got = Buffer.from(given);
  return got.length === expected.length && timingSafeEqual(got, expected);
}
