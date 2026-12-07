/**
 * A coach's From name and email signature. The words are kept as the editor's
 * own document, never as HTML, so what we send is only ever built here.
 */

export const SIGNATURE_TEMPLATES = ["photo", "logo", "ps"] as const;
export type SignatureTemplate = (typeof SIGNATURE_TEMPLATES)[number];

export type SignatureNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: SignatureNode[];
};

export type EmailSignature = {
  on: boolean;
  /** "" = their own name. */
  from_name: string;
  template: SignatureTemplate;
  /** Each template keeps its own words, so switching loses nothing. */
  docs: Partial<Record<SignatureTemplate, SignatureNode>>;
  logo_url: string | null;
};

export const FROM_NAME_MAX_CHARS = 80;
export const SIGNATURE_DOC_MAX_CHARS = 20_000;

type NameFields = { first_name?: string | null; last_name?: string | null; full_name?: string | null };

/** The coach's own name: first and last, or the full name on older profiles without them. */
export function senderName(profile: NameFields): string {
  const first = profile.first_name?.trim();
  const last = profile.last_name?.trim();
  return first && last ? `${first} ${last}` : profile.full_name?.trim() || first || "";
}

/** Safe to put in an email's From line. */
export function cleanFromName(raw: string): string {
  return raw.replace(/[\r\n<>"]/g, " ").replace(/\s+/g, " ").trim().slice(0, FROM_NAME_MAX_CHARS);
}

export function isSignatureTemplate(value: unknown): value is SignatureTemplate {
  return (SIGNATURE_TEMPLATES as readonly unknown[]).includes(value);
}

export function readSignature(raw: unknown): EmailSignature {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<EmailSignature>;
  return {
    on: s.on === true,
    from_name: typeof s.from_name === "string" ? s.from_name : "",
    template: isSignatureTemplate(s.template) ? s.template : "photo",
    docs: s.docs && typeof s.docs === "object" ? s.docs : {},
    logo_url: typeof s.logo_url === "string" ? s.logo_url : null,
  };
}

// ── Ready-made words ────────────────────────────────────────────────────────

const text = (value: string): SignatureNode => ({ type: "text", text: value });
const bold = (value: string): SignatureNode => ({ type: "text", text: value, marks: [{ type: "bold" }] });
const link = (value: string, href: string, strong = false): SignatureNode => ({
  type: "text",
  text: value,
  marks: [{ type: "link", attrs: { href } }, ...(strong ? [{ type: "bold" }] : [])],
});
const line = (...content: SignatureNode[]): SignatureNode => ({ type: "paragraph", content });
const gap: SignatureNode = { type: "paragraph" };

export function defaultSignatureDocs(input: {
  name: string;
  business: string;
  phone: string;
  email: string;
  linkedin: string;
  scoreUrl: string;
  bookingUrl: string;
  callName: string;
}): Record<SignatureTemplate, SignatureNode> {
  const { name, business, phone, email, linkedin, scoreUrl, bookingUrl, callName } = input;
  // "Hilary McNair, Profit Coach" already says the name: don't say it twice.
  const named = Boolean(name) && business.toLowerCase().includes(name.toLowerCase());

  const links = [
    ...(scoreUrl ? [link("Get your BOSS Score", scoreUrl)] : []),
    ...(linkedin ? [link("LinkedIn", linkedin)] : []),
  ].flatMap((l, i) => (i ? [text("  |  "), l] : [l]));
  const photo = [
    ...(named || !name ? [] : [line(bold(name))]),
    ...(business ? [line(named || !name ? bold(business) : text(business))] : []),
    ...(phone ? [line(text(phone))] : []),
    ...(links.length ? [line(...links)] : []),
  ];

  const logo = [
    ...(email ? [line(link(email, `mailto:${email}`))] : []),
    ...(phone ? [line(text(phone))] : []),
    ...(scoreUrl
      ? [gap, line(link("Get your BOSS Score", scoreUrl), text(" and see what's holding your profit back."))]
      : []),
    ...(linkedin ? [gap, line(link(name ? `${name} on LinkedIn` : "LinkedIn", linkedin))] : []),
  ];

  const ways = [
    ...(scoreUrl
      ? [line(link("Get your BOSS Score.", scoreUrl, true), text(" Answer a few quick questions and see what's holding your profit back."))]
      : []),
    ...(bookingUrl
      ? [line(link(`Book a ${callName}.`, bookingUrl, true), text(" We find the one thing slowing your business down, and what to do about it."))]
      : []),
    ...(linkedin
      ? [line(link("Connect with me on LinkedIn.", linkedin, true), text(" I share ideas to help owners make more profit in less time."))]
      : []),
  ];
  const ps = ways.length
    ? [
        line(
          bold("P.S."),
          text(
            ways.length === 1
              ? " When you're ready, here's how I can help you grow your business:"
              : ` When you're ready, here are ${ways.length} ways I can help you grow your business:`
          )
        ),
        { type: "orderedList", content: ways.map((w) => ({ type: "listItem", content: [w] })) },
      ]
    : [line(bold("P.S."), text(" "))];

  const doc = (content: SignatureNode[]): SignatureNode => ({ type: "doc", content: content.length ? content : [gap] });
  return { photo: doc(photo), logo: doc(logo), ps: doc(ps) };
}

// ── Into the email ──────────────────────────────────────────────────────────

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function nodeToHtml(node: SignatureNode): string {
  if (node.type === "text") {
    let out = escapeHtml(String(node.text ?? "")).replace(/ {2}/g, " &nbsp;");
    for (const mark of Array.isArray(node.marks) ? node.marks : []) {
      if (mark.type === "bold") out = `<strong>${out}</strong>`;
      if (mark.type === "italic") out = `<em>${out}</em>`;
      const href = String(mark.attrs?.href ?? "");
      if (mark.type === "link" && /^(https?:\/\/|mailto:|tel:)/i.test(href)) {
        out = `<a href="${escapeHtml(href)}" style="color:#0c5290;text-decoration:underline;">${out}</a>`;
      }
    }
    return out;
  }
  if (node.type === "hardBreak") return "<br>";
  const inner = (Array.isArray(node.content) ? node.content : []).map(nodeToHtml).join("");
  if (node.type === "paragraph") return `<p style="margin:0;">${inner || "&nbsp;"}</p>`;
  if (node.type === "listItem") return `<li style="margin:0 0 6px;">${inner}</li>`;
  if (node.type === "orderedList") return `<ol style="margin:10px 0 0;padding-left:22px;">${inner}</ol>`;
  if (node.type === "bulletList") return `<ul style="margin:10px 0 0;padding-left:22px;">${inner}</ul>`;
  return inner;
}

/** The signature as it lands in the email. The Settings editor copies these sizes: change both together. */
export function renderSignature(signature: EmailSignature, avatarUrl: string | null | undefined): string {
  const doc = signature.docs[signature.template];
  const words = doc ? nodeToHtml(doc) : "";
  const photo = signature.template === "photo" && avatarUrl;
  const logo = signature.template === "logo" && signature.logo_url;
  if (!words && !photo && !logo) return "";
  const photoCell = photo
    ? `<td style="padding:0 16px 0 0;vertical-align:top;"><img src="${escapeHtml(photo)}" alt="" width="72" height="72" style="display:block;border:0;width:72px;height:72px;border-radius:50%;object-fit:cover;"></td>`
    : "";
  const logoTop = logo
    ? `<img src="${escapeHtml(logo)}" alt="" width="180" style="display:block;border:0;width:180px;height:auto;margin:0 0 12px;">`
    : "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;border-collapse:collapse;"><tr>${photoCell}<td style="vertical-align:top;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#334155;">${logoTop}${words}</td></tr></table>`;
}
