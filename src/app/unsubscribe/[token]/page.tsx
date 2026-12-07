import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmailChoices } from "@/components/unsubscribe/EmailChoices";
import { figtree } from "@/fonts";
import { loadEmailPreference } from "@/lib/email/emailPreferences";
import { senderName } from "@/lib/email/emailSignature";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/** Where the Unsubscribe link in a coach's automatic emails lands. */

export const metadata: Metadata = {
  title: "Your email choices",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function UnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
  const preference = await loadEmailPreference((await params).token);
  if (!preference) notFound();
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("first_name, last_name, full_name")
    .eq("id", preference.coachId)
    .maybeSingle();
  return (
    <main className={`${figtree.variable} flex min-h-dvh items-start justify-center bg-slate-50 px-4 py-12 sm:items-center`}>
      <EmailChoices
        token={preference.token}
        email={preference.email}
        coachName={(profile && senderName(profile)) || "your coach"}
        initialOptedOut={preference.optedOut}
      />
    </main>
  );
}
