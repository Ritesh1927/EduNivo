import { getAuthUser } from "@/lib/auth-server";
import { connectDB } from "@/lib/db";
import { accessMap } from "@/lib/subscriptions/access";
import { fail, ok } from "@/lib/subscriptions/http";

// GET /api/subscription/access -- what this school's subscription unlocks,
// for the sidebar, mobile nav, page gate and useFeature(). data: null = no
// restriction (the default: the Super Admin hasn't turned on "Enforce
// feature access", or the school isn't on a package in this module). Fails
// open on any error, so this can never lock a school out of the app.
export async function GET(req: Request) {
  const auth = getAuthUser(req);
  if (!auth || !["schooladmin", "teacher", "parent", "student"].includes(auth.role)) return fail("Unauthorized.", 401);
  try {
    await connectDB();
    const map = await accessMap(String(auth.schoolId));
    return ok({ data: map ? { features: map.features, lockedPages: map.lockedPages, lockedApis: map.lockedApis } : null });
  } catch (err) {
    console.error("[subscriptions] access check failed", err);
    return ok({ data: null });
  }
}
