import { supabaseClient } from "@/lib/supabaseClient";
import type { SupportTask } from "@/lib/support/followUps";

const TASK_SELECT = "id, report_id, body, due_on, state, quote, said_by_profile:profiles!said_by (first_name, full_name)";

/** Tasks not ticked yet, and Ava's suggestions still to answer: one chat's, or every chat's. */
export async function loadOpenSupportTasks(reportId?: string): Promise<SupportTask[]> {
  let query = supabaseClient.from("support_tasks").select(TASK_SELECT).is("done_at", null).neq("state", "dismissed");
  if (reportId) query = query.eq("report_id", reportId);
  const { data, error } = await query.order("due_on").order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const said = row.said_by_profile as unknown as { first_name: string | null; full_name: string | null } | null;
    return {
      id: row.id,
      report_id: row.report_id,
      body: row.body,
      due_on: row.due_on,
      suggested: row.state === "suggested",
      quote: row.quote,
      saidBy: said?.first_name?.trim() || said?.full_name?.trim().split(" ")[0] || null,
    };
  });
}

export async function addSupportTask(input: {
  reportId: string;
  createdBy: string;
  body: string;
  dueOn: string;
}): Promise<void> {
  const { error } = await supabaseClient.from("support_tasks").insert({
    report_id: input.reportId,
    created_by: input.createdBy,
    body: input.body,
    due_on: input.dueOn,
  });
  if (error) throw new Error(error.message);
}

export async function moveSupportTask(id: string, dueOn: string): Promise<void> {
  const { error } = await supabaseClient.from("support_tasks").update({ due_on: dueOn }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function tickSupportTask(id: string, doneBy: string | null): Promise<void> {
  const { error } = await supabaseClient
    .from("support_tasks")
    .update({ done_at: new Date().toISOString(), done_by: doneBy })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** BCA pressed Add on Ava's suggestion: from here it's a task like any other. */
export async function acceptSuggestedTask(id: string, userId: string | null, dueOn: string): Promise<void> {
  const { error } = await supabaseClient
    .from("support_tasks")
    .update({ state: "added", created_by: userId, due_on: dueOn })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function dismissSuggestedTask(id: string): Promise<void> {
  const { error } = await supabaseClient.from("support_tasks").update({ state: "dismissed" }).eq("id", id);
  if (error) throw new Error(error.message);
}
