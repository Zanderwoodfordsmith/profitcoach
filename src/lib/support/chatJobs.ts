import { supportTicketPath } from "@/components/admin/roadmap/jobCoachOnScreen";
import { addRoadmapJob, roadmapAuthHeaders } from "@/components/admin/roadmap/useRoadmapData";
import { MEMBER_WORK_PROJECT } from "@/lib/roadmap/projectTypes";
import { isTeamMember, type RoadmapJob } from "@/lib/roadmap/types";
import { supabaseClient } from "@/lib/supabaseClient";
import { dayKey, FINISHED_JOB_STATUSES, type SupportTask } from "@/lib/support/followUps";

/**
 * Jobs made on Support chats (16 Dec, job 437): tasks became roadmap jobs, so
 * they sit on the job list too. support_tasks keeps only Ava's suggestions.
 */

export type ChatJob = {
  id: string;
  job_number: number;
  title: string;
  /** YYYY-MM-DD, or null for no day. */
  planned_on: string | null;
  assignee: string | null;
  /** The chat it was made on; null for a job made elsewhere for the coach. */
  support_ticket_id: string | null;
  chat: { title: string | null } | null;
};

const JOB_SELECT = "id, job_number, title, planned_on, assignee, support_ticket_id, chat:community_feedback_reports!support_ticket_id (title)";
const SUGGESTION_SELECT = "id, report_id, body, due_on, quote, said_by_profile:profiles!said_by (first_name, full_name)";

/**
 * Jobs not done yet: one chat's; with its coach, every job for that coach too,
 * whichever chat (or page) it was made on; or, with no chat, every chat's.
 */
export async function loadChatJobs(scope?: { reportId: string; coachId?: string | null }): Promise<ChatJob[]> {
  let query = supabaseClient
    .from("roadmap_jobs")
    .select(JOB_SELECT)
    .not("status", "in", `(${FINISHED_JOB_STATUSES.join(",")})`);
  if (!scope) query = query.not("support_ticket_id", "is", null);
  else if (scope.coachId) query = query.or(`support_ticket_id.eq.${scope.reportId},coach_id.eq.${scope.coachId}`);
  else query = query.eq("support_ticket_id", scope.reportId);
  const { data, error } = await query.order("planned_on", { ascending: true, nullsFirst: false }).order("created_at");
  if (error) throw new Error(error.message);
  // One chat per job (a many-to-one join), whatever the generated types say.
  return (data ?? []) as unknown as ChatJob[];
}

/** What Ava thinks BCA promised, still to add or dismiss: one chat's, or every chat's. */
export async function loadAvaSuggestions(reportId?: string): Promise<SupportTask[]> {
  let query = supabaseClient.from("support_tasks").select(SUGGESTION_SELECT).eq("state", "suggested").is("done_at", null);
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
      suggested: true,
      quote: row.quote,
      saidBy: said?.first_name?.trim() || said?.full_name?.trim().split(" ")[0] || null,
    };
  });
}

/** For the inbox's Follow up: every chat's jobs that have a day, and Ava's suggestions. */
export async function loadSupportFollowUps(): Promise<SupportTask[]> {
  const [jobs, suggested] = await Promise.all([loadChatJobs(), loadAvaSuggestions()]);
  const dated = jobs.flatMap((job) =>
    job.planned_on && job.support_ticket_id
      ? [{ id: job.id, report_id: job.support_ticket_id, body: job.title, due_on: job.planned_on }]
      : []
  );
  return [...dated, ...suggested];
}

async function patchJob(id: string, patch: { status?: "done"; plannedOn?: string }): Promise<void> {
  const headers = await roadmapAuthHeaders();
  if (!headers) throw new Error("Please sign in again.");
  const res = await fetch(`/api/admin/roadmap/${id}`, { method: "PATCH", headers, body: JSON.stringify(patch) });
  if (!res.ok) throw new Error("Could not save the job.");
}

/** Ticked on the chat: Done on the job list, as ticking it on the Planner does. */
export function tickChatJob(id: string): Promise<void> {
  return patchJob(id, { status: "done" });
}

export function moveChatJob(id: string, dueOn: string): Promise<void> {
  return patchJob(id, { plannedOn: dueOn });
}

/**
 * BCA pressed Add job on Ava's suggestion: it becomes a job on this chat, for
 * whoever promised it, in Done for you.
 */
export async function addJobFromSuggestion(
  task: SupportTask,
  input: { coachId: string | null; userId: string | null; dueOn: string }
): Promise<void> {
  // Marked added first (so Ava doesn't suggest it again), else the reload when the job lands shows it back.
  const mark = (state: "added" | "suggested") =>
    supabaseClient.from("support_tasks").update({ state, created_by: input.userId, due_on: input.dueOn }).eq("id", task.id);
  const { error } = await mark("added");
  if (error) throw new Error(error.message);
  const job = await addRoadmapJob({
    title: task.body,
    notes: task.quote ? `${task.saidBy ?? "BCA"} said: "${task.quote}"` : null,
    status: "todo",
    area: "set-up",
    assignee: isTeamMember(task.saidBy) ? task.saidBy : null,
    plannedOn: input.dueOn,
    coachId: input.coachId,
    supportTicketId: task.report_id,
    appPath: supportTicketPath(task.report_id),
  });
  if (!job) {
    await mark("suggested");
    throw new Error("Could not add the job.");
  }
}

/** Typed under the coach's jobs on a chat: the same job the Job button makes, without the form. */
export function addChatJob(title: string, input: { reportId: string; coachId: string | null }): Promise<RoadmapJob | null> {
  return addRoadmapJob({
    title,
    status: "todo",
    area: "set-up",
    project: MEMBER_WORK_PROJECT,
    plannedOn: dayKey(1),
    coachId: input.coachId,
    supportTicketId: input.reportId,
    appPath: supportTicketPath(input.reportId),
  });
}

export async function dismissSuggestion(id: string): Promise<void> {
  const { error } = await supabaseClient.from("support_tasks").update({ state: "dismissed" }).eq("id", id);
  if (error) throw new Error(error.message);
}
