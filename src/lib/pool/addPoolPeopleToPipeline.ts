import { chunkArray } from "@/lib/chunkArray";
import { openPoolPersonAsProspect } from "@/lib/pool/openPoolPersonAsProspect";
import type { PipelineAddStage } from "@/lib/pool/pipelineAddStages";
import { canonicalizeProspectStatus } from "@/lib/prospectStatus";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const CHUNK = 80;
const AT_ONCE = 5;

export type AddToPipelineResult = {
  /** Now on Pipeline at the picked stage. */
  added: number;
  /** Already past the Pool stage, or a client: left as they are. */
  already: number;
  /** No LinkedIn profile, email or phone, so no Pipeline person could be made. */
  skipped: number;
  /** Contacts row id → its Pipeline person, so the page can link the names. */
  contactByItem: Record<string, string>;
};

/**
 * Add to Pipeline on Contacts (job 462): find or make the Pipeline person for
 * each ticked row, then give the ones still at the Pool stage a real stage,
 * which is what brings them onto the Pipeline board (see isStillInPool).
 */
export async function addPoolPeopleToPipeline(opts: {
  coachId: string;
  itemIds: string[];
  stage: PipelineAddStage;
}): Promise<AddToPipelineResult> {
  const contactByItem: Record<string, string> = {};
  let skipped = 0;

  for (const batch of chunkArray(opts.itemIds, AT_ONCE)) {
    const results = await Promise.all(
      batch.map(async (itemId) => {
        try {
          const opened = await openPoolPersonAsProspect({
            coachId: opts.coachId,
            itemId,
            conversation: false,
          });
          return { itemId, contactId: opened.contactId };
        } catch (err) {
          const message = err instanceof Error ? err.message : "";
          // Nothing to match them on: leave them out and say so.
          if (/needs a LinkedIn profile/i.test(message)) return { itemId, contactId: null };
          throw err;
        }
      })
    );
    for (const result of results) {
      if (result.contactId) contactByItem[result.itemId] = result.contactId;
      else skipped += 1;
    }
  }

  const contactIds = [...new Set(Object.values(contactByItem))];
  const toStage: string[] = [];
  for (const chunk of chunkArray(contactIds, CHUNK)) {
    const { data, error } = await supabaseAdmin
      .from("contacts")
      .select("id, type, prospect_status")
      .eq("coach_id", opts.coachId)
      .in("id", chunk);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const status = canonicalizeProspectStatus(row.prospect_status as string | null);
      if (row.type === "prospect" && (status == null || status === "leads")) {
        toStage.push(row.id as string);
      }
    }
  }

  for (const chunk of chunkArray(toStage, CHUNK)) {
    const { error } = await supabaseAdmin
      .from("contacts")
      .update({ prospect_status: opts.stage })
      .eq("coach_id", opts.coachId)
      .in("id", chunk);
    if (error) throw new Error(error.message);
  }

  return {
    added: toStage.length,
    already: contactIds.length - toStage.length,
    skipped,
    contactByItem,
  };
}
