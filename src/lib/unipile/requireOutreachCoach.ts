import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { ensureCoachRowExists } from "@/lib/booking/bookingService";

/**
 * Coach-scoped outreach APIs.
 * Admins may act as themselves (pilot) via allowAdminSelf when not impersonating.
 */
export async function requireOutreachCoach(request: Request): Promise<
  | { error: string; coachId: null; bca: false }
  | { error: null; coachId: string; /** BCA is asking, not the coach. */ bca: boolean }
> {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) {
    return { error: auth.error ?? "Not authorized.", coachId: null, bca: false };
  }
  try {
    await ensureCoachRowExists(auth.userId);
  } catch {
    return { error: "Coach profile missing.", coachId: null, bca: false };
  }
  return { error: null, coachId: auth.userId, bca: auth.callerIsAdmin };
}
