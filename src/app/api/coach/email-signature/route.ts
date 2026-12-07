import { NextResponse } from "next/server";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { loadCoachLinks } from "@/lib/agent/coachLinks";
import { getOkMailingAccount } from "@/lib/unipile/outreachAccounts";
import { normalizeUnipileProvider } from "@/lib/unipile/providers";
import {
  cleanFromName,
  defaultSignatureDocs,
  isSignatureTemplate,
  readSignature,
  senderName,
  SIGNATURE_DOC_MAX_CHARS,
  SIGNATURE_TEMPLATES,
  type EmailSignature,
} from "@/lib/email/emailSignature";

const COLUMNS = "first_name, last_name, full_name, coach_business_name, phone, linkedin_url, email_signature";
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
// Outlook on a computer can't show WebP, so logos are PNG or JPEG only.
const LOGO_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };

/** What they saved, as it is in the database. */
async function loadSaved(coachId: string): Promise<EmailSignature | null> {
  const { data, error } = await supabaseAdmin.from("profiles").select("email_signature").eq("id", coachId).maybeSingle();
  return error || !data ? null : readSignature(data.email_signature);
}

async function save(coachId: string, signature: EmailSignature) {
  const { error } = await supabaseAdmin.from("profiles").update({ email_signature: signature }).eq("id", coachId);
  if (error) {
    console.error("email signature save:", error.message);
    return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  }
  return NextResponse.json({ signature });
}

/** Their signature, with ready-made words in any template they haven't touched. */
export async function GET(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) return NextResponse.json({ error: auth.error ?? "Unauthorized" }, { status: 401 });
  const [{ data: profile }, mailbox, links] = await Promise.all([
    supabaseAdmin.from("profiles").select(COLUMNS).eq("id", auth.userId).maybeSingle(),
    getOkMailingAccount(auth.userId).catch(() => null),
    loadCoachLinks(auth.userId).catch(() => null),
  ]);
  if (!profile) return NextResponse.json({ error: "Could not load your signature." }, { status: 500 });

  const address = mailbox?.display_name?.includes("@") ? mailbox.display_name.trim() : "";
  const linkedin = (profile.linkedin_url as string | null)?.trim() ?? "";
  const signature = readSignature(profile.email_signature);
  const defaults = defaultSignatureDocs({
    name: senderName(profile),
    business: (profile.coach_business_name as string | null)?.trim() ?? "",
    phone: (profile.phone as string | null)?.trim() ?? "",
    email: address,
    linkedin: /^https?:\/\//i.test(linkedin) ? linkedin : "",
    scoreUrl: links?.score ?? "",
    bookingUrl: links?.booking ?? "",
    callName: links?.callName ?? "Constraint Call",
  });
  return NextResponse.json({
    signature: { ...signature, docs: { ...defaults, ...signature.docs } },
    mailbox: mailbox ? { address, outlook: normalizeUnipileProvider(mailbox.provider) !== "GOOGLE" } : null,
  });
}

export async function PATCH(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) return NextResponse.json({ error: auth.error ?? "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Partial<EmailSignature> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  const next = await loadSaved(auth.userId);
  if (!next) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });

  if (typeof body.on === "boolean") next.on = body.on;
  if (typeof body.from_name === "string") next.from_name = cleanFromName(body.from_name);
  if (isSignatureTemplate(body.template)) next.template = body.template;
  for (const template of SIGNATURE_TEMPLATES) {
    const doc = body.docs?.[template];
    if (!doc || typeof doc !== "object" || doc.type !== "doc") continue;
    if (JSON.stringify(doc).length > SIGNATURE_DOC_MAX_CHARS) {
      return NextResponse.json({ error: "Your signature is too long. Shorten it a little." }, { status: 400 });
    }
    next.docs = { ...next.docs, [template]: doc };
  }
  return save(auth.userId, next);
}

/** Upload a logo for the Logo template. */
export async function POST(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) return NextResponse.json({ error: auth.error ?? "Unauthorized" }, { status: 401 });
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a picture first." }, { status: 400 });
  const ext = LOGO_EXT[file.type];
  if (!ext) return NextResponse.json({ error: "Your logo needs to be a PNG or JPEG." }, { status: 400 });
  if (file.size > MAX_LOGO_BYTES) return NextResponse.json({ error: "Your logo needs to be 2MB or smaller." }, { status: 400 });
  const current = await loadSaved(auth.userId);
  if (!current) return NextResponse.json({ error: "Your logo didn't upload. Try again." }, { status: 500 });

  // A new name each time: emails already sent keep the logo they went out with.
  const path = `${auth.userId}/signature-logo-${Date.now()}.${ext}`;
  const { error } = await supabaseAdmin.storage
    .from("avatars")
    .upload(path, await file.arrayBuffer(), { contentType: file.type });
  if (error) {
    console.error("signature logo upload:", error.message);
    return NextResponse.json({ error: "Your logo didn't upload. Try again." }, { status: 500 });
  }
  const logo_url = supabaseAdmin.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  return save(auth.userId, { ...current, logo_url });
}
