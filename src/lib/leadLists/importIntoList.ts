import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * A list the coach already has open, for an import to fill instead of making
 * a new one (the empty-list start screen). Null when it isn't theirs.
 */
export async function ownedImportList(
  coachId: string,
  listId: string | null | undefined
): Promise<{ id: string; name: string } | null> {
  const id = listId?.trim();
  if (!id) return null;
  const { data } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("id, name")
    .eq("id", id)
    .eq("coach_id", coachId)
    .eq("kind", "audience")
    .maybeSingle();
  return data
    ? { id: data.id as string, name: (data.name as string) ?? "" }
    : null;
}
