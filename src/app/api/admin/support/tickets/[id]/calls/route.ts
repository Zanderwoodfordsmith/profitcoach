import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { loadCoachCalls } from "@/lib/support/coachCalls";
import { loadTicketSupportCallContact } from "@/lib/support/supportCallPrefill";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Past and coming calls between BCA and the person on this ticket. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error ?? "Not authorized." }, { status: 401 });
  }
  const { id } = await context.params;
  const { data: ticket, error } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("created_by, contact_email, submitter_name")
    .eq("id", id)
    .maybeSingle();
  if (error || !ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });

  try {
    const contact = await loadTicketSupportCallContact({
      created_by: (ticket.created_by as string | null) ?? null,
      contact_email: (ticket.contact_email as string | null) ?? null,
      submitter_name: (ticket.submitter_name as string | null) ?? null,
    });
    const result = await loadCoachCalls({
      coachId: (ticket.created_by as string | null) ?? null,
      email: contact.email ?? null,
      fullName: [contact.firstName, contact.lastName].filter(Boolean).join(" ") || null,
      fresh: new URL(request.url).searchParams.get("fresh") === "1",
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error("admin/support/calls:", err);
    return NextResponse.json({ error: "Couldn't load calls." }, { status: 500 });
  }
}
