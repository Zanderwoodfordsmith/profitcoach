import { pageScope } from "@/lib/launch/avaWork";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

import { BLUEPRINT_PAGES, BLUEPRINT_SECTIONS, fieldValue } from "./blueprint";
import { pageStatus } from "./pageStatus";
import { RECOMMENDED_PAGES } from "./sectionWorkflow";
import type { PracticeKnowledgeRow } from "./types";

/**
 * A page that's Done on release (none since 11 Dec) stays Done when the coach
 * changes it, so the change is noted for BCA instead (7 Dec): a line in the
 * page's Activity, and a dot on the Launch view for two weeks.
 */
export const COACH_EDIT_SHOWN_DAYS = 14;

/** The titles of the page's sections whose words differ between two versions. */
export function changedSections(slug: string, before: PracticeKnowledgeRow, after: PracticeKnowledgeRow): string[] {
  return BLUEPRINT_SECTIONS.filter((ref) => {
    if (ref.page.slug !== slug || ref.section.face === "stored") return false;
    if (ref.section.source === "we_build") {
      return JSON.stringify(before.built_sections[ref.key]?.blocks ?? null) !== JSON.stringify(after.built_sections[ref.key]?.blocks ?? null);
    }
    return (ref.section.fields ?? []).some(
      (f) => JSON.stringify(fieldValue(before.payload, f.path)?.value ?? null) !== JSON.stringify(fieldValue(after.payload, f.path)?.value ?? null)
    );
  }).map((ref) => ref.section.title);
}

/** After the coach's own save. One line a day per page (the page saves as they type). Never throws, so it can't stop the save. */
export async function recordCoachEdits(coachId: string, before: PracticeKnowledgeRow, after: PracticeKnowledgeRow): Promise<void> {
  try {
    for (const page of BLUEPRINT_PAGES.filter((p) => RECOMMENDED_PAGES.has(p.slug))) {
      if (pageStatus(page, before) !== "done") continue;
      const titles = changedSections(page.slug, before, after);
      if (!titles.length) continue;
      const jobKey = pageScope(page.slug);
      const { data: today } = await supabaseAdmin
        .from("launch_job_activity")
        .select("id, payload")
        .eq("coach_id", coachId)
        .eq("job_key", jobKey)
        .eq("kind", "event")
        .not("payload->coachEdit", "is", null)
        .gte("created_at", new Date(Date.now() - 86_400_000).toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const already = ((today?.payload as { coachEdit?: string[] } | undefined)?.coachEdit ?? []);
      const coachEdit = [...new Set([...already, ...titles])];
      if (today && coachEdit.length === already.length) continue;
      const line = { body: `The coach changed ${coachEdit.join(", ")}.`, payload: { coachEdit } };
      const { error } = today
        ? await supabaseAdmin.from("launch_job_activity").update(line).eq("id", today.id)
        : await supabaseAdmin.from("launch_job_activity").insert({ coach_id: coachId, job_key: jobKey, kind: "event", created_by: coachId, ...line });
      if (error) console.error("coach edits:", error.message);
    }
  } catch (err) {
    console.error("coach edits:", err instanceof Error ? err.message : "failed");
  }
}

/** The newest change per coach and page in the last two weeks, by `coach:job key`. */
export async function recentCoachEdits(coachIds: string[]): Promise<Map<string, { at: string; what: string[] }>> {
  const out = new Map<string, { at: string; what: string[] }>();
  if (!coachIds.length) return out;
  const { data } = await supabaseAdmin
    .from("launch_job_activity")
    .select("coach_id, job_key, payload, created_at")
    .in("coach_id", coachIds)
    .eq("kind", "event")
    .not("payload->coachEdit", "is", null)
    .gte("created_at", new Date(Date.now() - COACH_EDIT_SHOWN_DAYS * 86_400_000).toISOString())
    .order("created_at", { ascending: true });
  for (const r of data ?? []) {
    out.set(`${r.coach_id}:${r.job_key}`, { at: String(r.created_at), what: (r.payload as { coachEdit?: string[] }).coachEdit ?? [] });
  }
  return out;
}
