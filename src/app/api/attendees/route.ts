import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type RpcRow = {
  slug: string;
  directory_level: string | null;
  full_name: string | null;
  coach_business_name: string | null;
  avatar_url: string | null;
  directory_summary: string | null;
  location: string | null;
  linkedin_url: string | null;
  total_count: string | number | null;
};

/**
 * Public listing of coaches attending the conference (conference_status = yes).
 * Uses service role and `conference_attendees_page` RPC.
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(
      48,
      Math.max(1, parseInt(url.searchParams.get("pageSize") ?? "12", 10) || 12)
    );
    const search = (url.searchParams.get("search") ?? "").trim();
    const location = (url.searchParams.get("location") ?? "").trim();

    const { data, error } = await supabaseAdmin.rpc("conference_attendees_page", {
      p_search: search.length > 0 ? search : null,
      p_location: location.length > 0 ? location : null,
      p_limit: pageSize,
      p_offset: (page - 1) * pageSize,
    });

    if (error) {
      if (error.message?.includes("function") && error.message?.includes("does not exist")) {
        return NextResponse.json(
          {
            error:
              "The attendees list isn't available right now. Message Support and we'll sort it.",
          },
          { status: 503 }
        );
      }
      console.error("attendees rpc error:", error);
      return NextResponse.json(
        { error: "Could not load attendees." },
        { status: 500 }
      );
    }

    const rows = (data ?? []) as RpcRow[];
    const first = rows[0];
    const total =
      first && first.total_count != null ? Number(first.total_count) : 0;

    const attendees = rows.map((r) => ({
      slug: r.slug,
      directory_level: r.directory_level,
      full_name: r.full_name,
      coach_business_name: r.coach_business_name,
      avatar_url: r.avatar_url,
      directory_summary: r.directory_summary,
      location: r.location,
      linkedin_url: r.linkedin_url,
    }));

    return NextResponse.json({
      attendees,
      total,
      page,
      pageSize,
    });
  } catch (err) {
    console.error("attendees GET catch:", err);
    return NextResponse.json(
      { error: "Could not load attendees." },
      { status: 500 }
    );
  }
}
