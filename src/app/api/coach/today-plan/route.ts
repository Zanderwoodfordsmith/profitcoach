import { after, NextResponse } from "next/server";
import { refreshIntentSignals } from "@/lib/intentSignals";
import { requireShareCoach } from "@/lib/shareLinks/requireShareCoach";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { loadTodayState } from "@/lib/today/loadTodayState";
import { MINUTE_CHOICES, buildTodayPlan } from "@/lib/today/todayPlan";
import { countVipsWithProfiles, listVipPosts, refreshVipPosts } from "@/lib/today/vipPosts";

export const runtime = "nodejs";

/**
 * The Today list (job 329): today's plan for the coach, fitted to their minutes a day.
 * After answering, it checks LinkedIn for new comments on their posts (every 15 minutes
 * at most) and the next batch of VIPs' posts (15 VIPs a day), for the next visit.
 */
export async function GET(request: Request) {
  const auth = await requireShareCoach(request);
  if (auth.error || !auth.coachId) return NextResponse.json({ error: auth.error }, { status: 401 });
  const coachId = auth.coachId;
  try {
    const [state, vipPosts, vipsWithProfiles] = await Promise.all([
      loadTodayState(coachId),
      listVipPosts(coachId),
      countVipsWithProfiles(coachId),
    ]);
    after(async () => {
      await refreshIntentSignals(coachId).catch((err) => console.error("today comments:", err instanceof Error ? err.message : err));
      await refreshVipPosts(coachId).catch((err) => console.error("today vip posts:", err instanceof Error ? err.message : err));
    });
    return NextResponse.json({
      plan: buildTodayPlan(state),
      minutesSet: state.minutesSet,
      firstName: state.firstName,
      callsToday: state.callsToday,
      people: {
        replies: [...state.repliesWaiting, ...state.friendlyReplies],
        calls: state.callsDue,
        comments: state.postComments,
      },
      vip: { posts: vipPosts, withProfiles: vipsWithProfiles, tagged: state.vipTagged },
      content: state.content,
      week: {
        invites: state.invitesThisWeek,
        inviteCap: state.weeklyInviteCap,
        ssi: state.ssi,
        vipTagged: state.vipTagged,
        introducersTagged: state.introducersTagged,
        referralOff: state.referralOff,
      },
    });
  } catch (err) {
    console.error("today-plan:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not load your Today list." }, { status: 500 });
  }
}

/** Body: { minutes } — how many minutes a day the coach has. */
export async function PATCH(request: Request) {
  const auth = await requireShareCoach(request);
  if (auth.error || !auth.coachId) return NextResponse.json({ error: auth.error }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { minutes?: unknown };
  const minutes = Number(body.minutes);
  if (!(MINUTE_CHOICES as readonly number[]).includes(minutes)) {
    return NextResponse.json({ error: "Pick one of the times shown." }, { status: 400 });
  }
  const { error } = await supabaseAdmin.from("coaches").update({ daily_outreach_minutes: minutes }).eq("id", auth.coachId);
  if (error) return NextResponse.json({ error: "Could not save." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
