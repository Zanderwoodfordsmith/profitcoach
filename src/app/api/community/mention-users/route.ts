import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { displayNameFromProfile } from "@/lib/communityProfile";
import {
  compareAdminMentionOrder,
  compareMentionSearchResults,
  mentionMatchScore,
  mentionQueryWords,
  type MentionProfileRow,
} from "@/lib/communityMentionUsers";
import { isHiddenFromMentionPicker } from "@/lib/communityFormerStaff";
import { isBehindTheScenesStaff } from "@/lib/support/assignees";
import { verifyAccessToken } from "@/lib/auth/verifyAccessToken";

const PROFILE_SELECT =
  "id, full_name, first_name, last_name, avatar_url, role, access_removed_at" as const;

async function requireStaff(request: Request): Promise<
  | { ok: true; userId: string }
  | { ok: false; status: number; message: string }
> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length)
    : null;

  if (!token) {
    return { ok: false, status: 401, message: "Missing access token." };
  }

  const user = await verifyAccessToken(token);

  if (!user) {
    return { ok: false, status: 401, message: "Invalid access token." };
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role ?? null;
  if (role !== "coach" && role !== "admin") {
    return { ok: false, status: 403, message: "Staff only." };
  }

  return { ok: true, userId: user.id };
}

function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/** PostgREST `or` filter; "daniel m" also finds first "Daniel" + last "M…". */
function profileNameSearchFilter(needle: string): string {
  const words = mentionQueryWords(needle).map((word) =>
    escapeIlikePattern(word.replace(/[,()]/g, ""))
  );
  if (words.length > 1) {
    const first = words[0];
    const last = words[words.length - 1];
    return `full_name.ilike.%${words.join("%")}%,and(first_name.ilike.${first}%,last_name.ilike.${last}%)`;
  }
  const p = words[0] ?? "";
  return `first_name.ilike.${p}%,last_name.ilike.${p}%,full_name.ilike.%${p}%`;
}

type ProfileRow = MentionProfileRow & {
  avatar_url: string | null;
  access_removed_at?: string | null;
};

/** Former staff, anyone whose access an admin has removed, and behind-the-scenes staff (Delta IQ, Alex). */
function isHiddenProfile(
  row: Pick<ProfileRow, "id" | "access_removed_at" | "full_name" | "first_name" | "last_name">
): boolean {
  return (
    isHiddenFromMentionPicker(row.id) ||
    Boolean(row.access_removed_at) ||
    isBehindTheScenesStaff({
      id: row.id,
      full_name: row.full_name ?? null,
      first_name: row.first_name ?? null,
      last_name: row.last_name ?? null,
    })
  );
}

async function loadSlugByCoachId(coachIds: string[]): Promise<Record<string, string>> {
  if (coachIds.length === 0) return {};
  const { data: coaches } = await supabaseAdmin
    .from("coaches")
    .select("id, slug")
    .in("id", coachIds);
  return Object.fromEntries(
    (coaches ?? []).map((coach) => [coach.id as string, coach.slug as string])
  );
}

async function searchMentionProfiles(
  needle: string
): Promise<{ rows: ProfileRow[]; slugByCoach: Record<string, string> }> {
  const pattern = needle.toLowerCase();

  const [byNameRes, bySlugRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select(PROFILE_SELECT)
      .in("role", ["coach", "admin"])
      .or(profileNameSearchFilter(pattern))
      .limit(80),
    supabaseAdmin
      .from("coaches")
      .select("id, slug")
      .ilike("slug", `${escapeIlikePattern(mentionQueryWords(pattern).join("-"))}%`)
      .limit(25),
  ]);

  const byId = new Map<string, ProfileRow>();
  for (const row of (byNameRes.data ?? []) as ProfileRow[]) {
    byId.set(row.id, row);
  }

  const slugHits = bySlugRes.data ?? [];
  const slugByCoachFromHits = Object.fromEntries(
    slugHits.map((c) => [c.id as string, c.slug as string])
  );

  const missingCoachIds = slugHits
    .map((c) => c.id as string)
    .filter((id) => !byId.has(id));

  if (missingCoachIds.length > 0) {
    const { data: slugProfiles } = await supabaseAdmin
      .from("profiles")
      .select(PROFILE_SELECT)
      .in("id", missingCoachIds)
      .in("role", ["coach", "admin"]);
    for (const row of (slugProfiles ?? []) as ProfileRow[]) {
      byId.set(row.id, row);
    }
  }

  const rows = [...byId.values()];
  const coachIds = rows
    .filter((row) => row.role === "coach")
    .map((row) => row.id);
  const slugByCoach = {
    ...(await loadSlugByCoachId(coachIds)),
    ...slugByCoachFromHits,
  };

  return { rows, slugByCoach };
}

export async function GET(request: Request) {
  const auth = await requireStaff(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.message },
      { status: auth.status }
    );
  }

  const { searchParams } = new URL(request.url);
  const qRaw = searchParams.get("q") ?? "";
  const q = qRaw.trim();
  const prioritizeUserId = searchParams.get("prioritize")?.trim() || null;

  const toMentionUser = (row: ProfileRow) => ({
    id: row.id as string,
    display_name: displayNameFromProfile(row),
    avatar_url: row.avatar_url ?? null,
    role: row.role as string,
  });

  if (q.length === 0) {
    const prioritizeOk =
      prioritizeUserId && !isHiddenFromMentionPicker(prioritizeUserId)
        ? prioritizeUserId
        : null;
    const [priorityRes, adminsRes] = await Promise.all([
      prioritizeOk
        ? supabaseAdmin
            .from("profiles")
            .select(PROFILE_SELECT)
            .eq("id", prioritizeOk)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabaseAdmin
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("role", "admin")
        .limit(30),
    ]);

    if (adminsRes.error) {
      return NextResponse.json(
        { error: "Could not load users." },
        { status: 500 }
      );
    }

    const users: ReturnType<typeof toMentionUser>[] = [];
    if (priorityRes.data && !isHiddenProfile(priorityRes.data as ProfileRow)) {
      users.push(toMentionUser(priorityRes.data as ProfileRow));
    }

    const sorted = [...(adminsRes.data ?? [])]
      .filter(
        (row) => row.id !== prioritizeOk && !isHiddenProfile(row as ProfileRow)
      )
      .sort(compareAdminMentionOrder);

    users.push(...sorted.map((row) => toMentionUser(row as ProfileRow)));

    return NextResponse.json(
      { users: users.slice(0, 30) },
      { headers: { "Cache-Control": "private, max-age=60" } }
    );
  }

  const { rows, slugByCoach } = await searchMentionProfiles(q);

  const needle = q.toLowerCase();
  const matched = rows.filter(
    (row) =>
      !isHiddenProfile(row) &&
      mentionMatchScore(row, slugByCoach[row.id], needle) > 0
  );

  const data = matched
    .sort((a, b) =>
      compareMentionSearchResults(a, b, slugByCoach, needle, prioritizeUserId)
    )
    .slice(0, 30);

  const users = data.map(toMentionUser);

  return NextResponse.json(
    { users },
    { headers: { "Cache-Control": "private, max-age=30" } }
  );
}
