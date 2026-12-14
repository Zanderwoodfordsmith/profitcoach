/**
 * Gathers what the Today list (job 329) needs about one coach: people waiting,
 * hand-sent steps due, VIP and introducer tags, recent accepts, posts, SSI.
 * The rules live in todayPlan.ts.
 */

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { campaignKind } from "@/lib/practiceKnowledge/boardData";
import { countInvitesInRollingDays, loadCoachLinkedInSendSettings } from "@/lib/unipile/accountSendPlan";
import { effectiveWeeklyCap } from "@/lib/unipile/accountSendSafety";
import { getOkLinkedInAccount } from "@/lib/unipile/outreachAccounts";
import { BCA_WRITES_DAYS, DEFAULT_MINUTES, clampMinutes, type TodayContent, type TodayPerson, type TodayState } from "./todayPlan";

const DAY = 86_400_000;
const TZ = "Europe/London";

function nameOf(first: unknown, last: unknown, fallback = "Someone") {
  const n = [first, last].filter((x) => typeof x === "string" && x.trim()).join(" ").trim();
  return n || fallback;
}

function weekdayIn(tz: string, now = new Date()): number {
  const short = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: tz }).format(now);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(short);
}

/** Midnight on Monday this week in the coach's time zone. */
function weekStart(tz: string, now: number): number {
  const back = (weekdayIn(tz, new Date(now)) + 6) % 7;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now - back * DAY));
  const at = new Date(now);
  const offset = Date.parse(at.toLocaleString("en-US", { timeZone: tz })) - Date.parse(at.toLocaleString("en-US", { timeZone: "UTC" }));
  return Date.parse(`${day}T00:00:00Z`) - offset;
}

const CADENCE_DAYS: Record<string, number> = { weekly: 7, fortnightly: 14, monthly: 30 };

/**
 * Posts this week, drafts waiting and when the next newsletter is due. BCA
 * writes for the first 12 weeks after launch (the first invite), so the
 * coach approves rather than writes.
 */
async function loadContent(coachId: string, tz: string, now: number): Promise<TodayContent> {
  const monday = new Date(weekStart(tz, now)).toISOString();
  const nextMonday = new Date(weekStart(tz, now) + 7 * DAY).toISOString();
  const head = { count: "exact" as const, head: true };
  const [posted, publishedHere, scheduledWeek, drafts, nextSeven, issues, lastIssue, series, editions, firstInvite] = await Promise.all([
    supabaseAdmin.from("linkedin_post_history").select("id", head).eq("user_id", coachId).gte("posted_at", monday),
    supabaseAdmin.from("linkedin_scheduled_posts").select("id", head).eq("user_id", coachId).eq("status", "published").gte("published_at", monday),
    supabaseAdmin
      .from("linkedin_scheduled_posts")
      .select("id", head)
      .eq("user_id", coachId)
      .eq("status", "scheduled")
      .gte("scheduled_for", new Date(now).toISOString())
      .lt("scheduled_for", nextMonday),
    supabaseAdmin.from("linkedin_scheduled_posts").select("id", head).eq("user_id", coachId).eq("status", "draft"),
    supabaseAdmin
      .from("linkedin_scheduled_posts")
      .select("id", head)
      .eq("user_id", coachId)
      .eq("status", "scheduled")
      .gte("scheduled_for", new Date(now).toISOString())
      .lte("scheduled_for", new Date(now + 7 * DAY).toISOString()),
    supabaseAdmin.from("linkedin_newsletter_issues").select("id", head).eq("user_id", coachId),
    supabaseAdmin
      .from("linkedin_newsletter_issues")
      .select("published_at")
      .eq("user_id", coachId)
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin.from("linkedin_newsletter_series").select("cadence").eq("user_id", coachId).eq("status", "active").limit(1).maybeSingle(),
    supabaseAdmin.from("linkedin_newsletter_editions").select("id", head).eq("user_id", coachId).in("status", ["draft", "ready"]),
    supabaseAdmin
      .from("linkedin_campaign_leads")
      .select("invited_at")
      .eq("coach_id", coachId)
      .not("invited_at", "is", null)
      .order("invited_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  const launchedAt = firstInvite.data?.invited_at ? Date.parse(firstInvite.data.invited_at as string) : null;
  const issueCount = issues.count ?? 0;
  const hasNewsletter = issueCount > 0 || Boolean(series.data);
  const lastAt = lastIssue.data?.published_at ? Date.parse(lastIssue.data.published_at as string) : null;
  const every = CADENCE_DAYS[String(series.data?.cadence ?? "fortnightly")] ?? 14;
  const nextAt = lastAt != null ? lastAt + every * DAY : null;
  // A post published from here also shows in the imported history: count the bigger of the two.
  const postedThisWeek = Math.max(posted.count ?? 0, publishedHere.count ?? 0);
  return {
    bcaWrites: launchedAt == null || now - launchedAt < BCA_WRITES_DAYS * DAY,
    postsThisWeek: postedThisWeek + (scheduledWeek.count ?? 0),
    draftPosts: drafts.count ?? 0,
    postsScheduledNextWeek: nextSeven.count ?? 0,
    hasNewsletter,
    nextNewsletterAt: nextAt != null ? new Date(nextAt).toISOString() : null,
    newsletterNumber: issueCount + 1,
    newsletterDueSoon: hasNewsletter && (nextAt == null || nextAt <= now + 3 * DAY),
    newsletterDrafts: editions.count ?? 0,
  };
}

async function countTagged(coachId: string, tag: string): Promise<number> {
  const { count } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("id", { count: "exact", head: true })
    .eq("coach_id", coachId)
    .contains("tags", [tag]);
  return count ?? 0;
}

export async function loadTodayState(coachId: string): Promise<TodayState> {
  const now = Date.now();

  const [coachRow, linkedIn, sendSettings, invitesThisWeek, conversations, jobs, campaigns, vipTagged, introducersTagged, accepts, lastPost, scheduled, profileRow, bookings, comments, vipPosts] =
    await Promise.all([
      supabaseAdmin.from("coaches").select("daily_outreach_minutes, referral_off").eq("id", coachId).maybeSingle(),
      getOkLinkedInAccount(coachId).catch(() => null),
      loadCoachLinkedInSendSettings(coachId).catch(() => null),
      countInvitesInRollingDays(coachId, 7).catch(() => 0),
      supabaseAdmin
        .from("messaging_conversations")
        .select("id, prospect_name, prospect_business_name, prospect_avatar_url, prospect_linkedin_provider_id, unipile_chat_id, last_preview, last_message_at, today_done_at")
        .eq("coach_id", coachId)
        .eq("last_direction", "inbound")
        .gte("last_message_at", new Date(now - 14 * DAY).toISOString())
        .order("last_message_at", { ascending: false })
        .limit(30),
      supabaseAdmin
        .from("linkedin_send_jobs")
        .select("id, campaign_id, lead_id, step_id, scheduled_for")
        .eq("coach_id", coachId)
        .eq("status", "awaiting_coach")
        .order("scheduled_for", { ascending: true })
        .limit(500),
      supabaseAdmin
        .from("linkedin_campaigns")
        .select("id, name, status, source_playbook_id")
        .eq("coach_id", coachId)
        .eq("hidden_from_coach", false),
      countTagged(coachId, "VIP"),
      countTagged(coachId, "Introducer"),
      supabaseAdmin
        .from("linkedin_campaign_leads")
        .select("id, first_name, last_name, company, linkedin_url, connected_at")
        .eq("coach_id", coachId)
        .gte("connected_at", new Date(now - 14 * DAY).toISOString())
        .order("connected_at", { ascending: false })
        .limit(5),
      supabaseAdmin
        .from("linkedin_post_history")
        .select("posted_at")
        .eq("user_id", coachId)
        .order("posted_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("linkedin_scheduled_posts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", coachId)
        .eq("status", "scheduled")
        .gte("scheduled_for", new Date(now).toISOString())
        .lte("scheduled_for", new Date(now + 2 * DAY).toISOString()),
      supabaseAdmin.from("profiles").select("full_name").eq("id", coachId).maybeSingle(),
      supabaseAdmin
        .from("bookings")
        .select("id, prospect_name, starts_at, ends_at, status")
        .eq("coach_id", coachId)
        .gte("starts_at", new Date(now - 16 * 3_600_000).toISOString())
        .lte("starts_at", new Date(now + 16 * 3_600_000).toISOString())
        .order("starts_at", { ascending: true }),
      supabaseAdmin
        .from("coach_intent_signals")
        .select("id, name, headline, profile_url, context, comment_text, post_url, signal_at")
        .eq("coach_id", coachId)
        .eq("kind", "post_comment")
        .eq("status", "new")
        .gte("signal_at", new Date(now - 14 * DAY).toISOString())
        .order("signal_at", { ascending: false })
        .limit(20),
      supabaseAdmin
        .from("coach_vip_posts")
        .select("id", { count: "exact", head: true })
        .eq("coach_id", coachId)
        .eq("from_vip", true)
        .is("done_at", null)
        .is("commented_at", null)
        .gte("fetched_at", new Date(now - 14 * DAY).toISOString()),
    ]);

  const campaignById = new Map((campaigns.data ?? []).map((c) => [c.id as string, c]));
  // Running campaigns, sorted into VIP and the rest.
  const running = (campaigns.data ?? []).filter((c) => c.status === "running");
  const vipIds = new Set(
    running
      .filter((c) => campaignKind({ name: c.name as string | null, source_playbook_id: c.source_playbook_id as string | null }) === "vip")
      .map((c) => c.id as string)
  );
  const runningIds = new Set(running.map((c) => c.id as string));

  // Hand-sent steps (and call steps) waiting on the coach.
  const openJobs = (jobs.data ?? []).filter((j) => runningIds.has(j.campaign_id as string));
  const stepIds = [...new Set(openJobs.map((j) => j.step_id as string))];
  const leadIds = [...new Set(openJobs.map((j) => j.lead_id as string))];
  const [steps, leads, vipActive] = await Promise.all([
    stepIds.length
      ? supabaseAdmin.from("linkedin_campaign_steps").select("id, step_type").in("id", stepIds)
      : Promise.resolve({ data: [] as { id: string; step_type: string }[] }),
    leadIds.length
      ? supabaseAdmin
          .from("linkedin_campaign_leads")
          .select("id, first_name, last_name, company, linkedin_url")
          .in("id", leadIds.slice(0, 300))
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    vipIds.size
      ? supabaseAdmin
          .from("linkedin_campaign_leads")
          .select("id", { count: "exact", head: true })
          .in("campaign_id", [...vipIds])
          .in("status", ["queued", "in_sequence", "invited"])
      : Promise.resolve({ count: 0 }),
  ]);
  const stepType = new Map((steps.data ?? []).map((s) => [s.id as string, String(s.step_type)]));
  const leadById = new Map((leads.data ?? []).map((l) => [l.id as string, l]));

  const callsDue: TodayPerson[] = [];
  const vipDue: TodayPerson[] = [];
  const otherDue: TodayPerson[] = [];
  let vipLater = 0;
  for (const job of openJobs) {
    const lead = leadById.get(job.lead_id as string);
    const isVip = vipIds.has(job.campaign_id as string);
    const due = new Date(job.scheduled_for as string).getTime() <= now;
    if (!due) {
      if (isVip) vipLater += 1;
      continue;
    }
    const person: TodayPerson = {
      id: job.id as string,
      name: nameOf(lead?.first_name, lead?.last_name),
      detail:
        stepType.get(job.step_id as string) === "invite"
          ? ["Connection request", lead?.company as string | null].filter(Boolean).join(" · ")
          : (lead?.company as string | null) ?? null,
      href: (lead?.linkedin_url as string | null) ?? null,
    };
    const camp = campaignById.get(job.campaign_id as string);
    if (camp) {
      person.source = {
        label: (camp.name as string | null)?.replace(/\s*\(.*\)\s*$/, "").trim() || "Campaign",
        kind: campaignKind({ name: camp.name as string | null, source_playbook_id: camp.source_playbook_id as string | null }),
      };
    }
    if (stepType.get(job.step_id as string) === "call") callsDue.push(person);
    else if (isVip) vipDue.push(person);
    else otherDue.push(person);
  }

  // Ava's sort of each reply (ava_reply_triage): interested ones stay on top,
  // friendly ones are fitted to the time, pitches and "no thanks" drop off.
  const convs = conversations.data ?? [];
  const triageByConv = new Map<string, { disposition: string; next: string }>();
  if (convs.length) {
    const { data: triage } = await supabaseAdmin
      .from("ava_reply_triage")
      .select("conversation_id, disposition, next_step, admin_disposition, admin_next_step, created_at")
      .eq("coach_id", coachId)
      .in(
        "conversation_id",
        convs.map((c) => c.id as string)
      )
      .order("created_at", { ascending: false });
    for (const t of triage ?? []) {
      const id = t.conversation_id as string;
      if (triageByConv.has(id)) continue; // newest first
      triageByConv.set(id, {
        disposition: String(t.admin_disposition || t.disposition || ""),
        next: String(t.admin_next_step || t.next_step || ""),
      });
    }
  }
  // Which campaign each reply came from (by LinkedIn chat, then by person).
  const chatIds = convs.map((c) => c.unipile_chat_id as string | null).filter((x): x is string => Boolean(x));
  const providerIds = convs.map((c) => c.prospect_linkedin_provider_id as string | null).filter((x): x is string => Boolean(x));
  const sourceByChat = new Map<string, string>();
  const sourceByProvider = new Map<string, string>();
  if (chatIds.length || providerIds.length) {
    const [byChat, byProvider] = await Promise.all([
      chatIds.length
        ? supabaseAdmin.from("linkedin_campaign_leads").select("campaign_id, unipile_chat_id").eq("coach_id", coachId).in("unipile_chat_id", chatIds)
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      providerIds.length
        ? supabaseAdmin.from("linkedin_campaign_leads").select("campaign_id, linkedin_provider_id").eq("coach_id", coachId).in("linkedin_provider_id", providerIds)
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);
    for (const r of byChat.data ?? []) sourceByChat.set(r.unipile_chat_id as string, r.campaign_id as string);
    for (const r of byProvider.data ?? []) sourceByProvider.set(r.linkedin_provider_id as string, r.campaign_id as string);
  }
  const sourceFor = (c: Record<string, unknown>): TodayPerson["source"] => {
    const chat = c.unipile_chat_id ? sourceByChat.get(c.unipile_chat_id as string) : undefined;
    const id = chat ?? (c.prospect_linkedin_provider_id ? sourceByProvider.get(c.prospect_linkedin_provider_id as string) : undefined);
    const camp = id ? campaignById.get(id) : null;
    if (!camp) return null;
    return {
      label: (camp.name as string | null)?.replace(/\s*\(.*\)\s*$/, "").trim() || "Campaign",
      kind: campaignKind({ name: camp.name as string | null, source_playbook_id: camp.source_playbook_id as string | null }),
    };
  };

  const repliesWaiting: TodayPerson[] = [];
  const friendlyReplies: TodayPerson[] = [];
  const seen = new Set<string>(); // the same person can have two chats
  for (const c of convs) {
    // Marked Done (no reply needed) and they haven't written since.
    if (c.today_done_at && String(c.today_done_at) >= String(c.last_message_at)) continue;
    const who = String(c.prospect_name ?? c.id).trim().toLowerCase();
    if (seen.has(who)) continue;
    seen.add(who);
    const sort = triageByConv.get(c.id as string);
    if (sort && (sort.next === "no_reply" || sort.disposition === "not_interested")) continue;
    const person: TodayPerson = {
      id: c.id as string,
      name: (c.prospect_name as string | null)?.trim() || "Someone",
      detail: ((c.last_preview as string | null) ?? "").slice(0, 120) || null,
      href: `/coach/conversations?conversation=${c.id}`,
      when: c.last_message_at as string,
      avatar: (c.prospect_avatar_url as string | null) ?? null,
      source: sourceFor(c),
      interested: sort?.disposition === "interested",
    };
    if (sort?.disposition === "interested") repliesWaiting.push(person);
    else friendlyReplies.push(person);
  }

  const recentAccepts: TodayPerson[] = (accepts.data ?? []).map((l) => ({
    id: l.id as string,
    name: nameOf(l.first_name, l.last_name),
    detail: (l.company as string | null) ?? null,
    href: (l.linkedin_url as string | null) ?? null,
    when: l.connected_at as string,
  }));

  const lastPostAt = lastPost.data?.posted_at ? new Date(lastPost.data.posted_at as string).getTime() : null;
  const minutesRaw = coachRow.data?.daily_outreach_minutes as number | null | undefined;

  const tz = sendSettings?.timezone || TZ;
  const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const todayYmd = ymd(new Date(now));
  const callsToday = (bookings.data ?? [])
    .filter((b) => !/cancel/i.test(String(b.status ?? "")) && ymd(new Date(b.starts_at as string)) === todayYmd)
    .map((b) => ({
      id: b.id as string,
      name: (b.prospect_name as string | null)?.trim() || "Booked call",
      start: b.starts_at as string,
      end: (b.ends_at as string | null) ?? null,
    }));
  const fullName = String(profileRow.data?.full_name ?? "").trim();

  const postComments: TodayPerson[] = (comments.data ?? []).map((c) => ({
    id: c.id as string,
    name: (c.name as string | null)?.trim() || "Someone",
    detail: c.comment_text ? `“${String(c.comment_text).replace(/\s+/g, " ").slice(0, 140)}”` : c.context ? `On your post: ${c.context}` : null,
    href: (c.post_url as string | null) ?? (c.profile_url as string | null) ?? null,
    when: (c.signal_at as string | null) ?? null,
  }));
  const content = await loadContent(coachId, tz, now);

  return {
    firstName: fullName.split(/\s+/)[0] || null,
    callsToday,
    weekday: weekdayIn(sendSettings?.timezone || TZ),
    minutes: minutesRaw ? clampMinutes(minutesRaw) : DEFAULT_MINUTES,
    minutesSet: Boolean(minutesRaw),
    linkedInConnected: Boolean(linkedIn),
    repliesWaiting,
    friendlyReplies,
    callsDue,
    vipDue,
    vipLater,
    vipActive: vipActive.count ?? 0,
    hasVipCampaign: vipIds.size > 0,
    otherDue,
    vipTagged,
    introducersTagged,
    referralOff: Boolean(coachRow.data?.referral_off),
    recentAccepts,
    daysSincePost: lastPostAt == null ? null : Math.floor((now - lastPostAt) / DAY),
    postScheduledSoon: (scheduled.count ?? 0) > 0,
    ssi: sendSettings?.ssi_score ?? null,
    invitesThisWeek,
    weeklyInviteCap: sendSettings
      ? effectiveWeeklyCap({
          weeklyTarget: sendSettings.weekly_invite_target,
          ssiScore: sendSettings.ssi_score,
          warmupStartedAt: sendSettings.warmup_started_at,
          warmupEnabled: sendSettings.warmup_enabled,
        })
      : 0,
    postComments,
    vipPosts: vipPosts.count ?? 0,
    content,
  };
}
