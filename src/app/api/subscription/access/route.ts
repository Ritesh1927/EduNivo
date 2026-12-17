import { getAuthUser } from "@/lib/auth-server";
import { connectDB } from "@/lib/db";
import { allowedModules } from "@/lib/subscriptions/core";
import { fail, ok } from "@/lib/subscriptions/http";

// GET /api/subscription/access -- which dashboard modules this school's
// subscription opens. modules: null = no restriction (the default: the
// Super Admin hasn't turned on "Enforce feature access", or the school
// isn't on a package in this module). Fails open on any error, so this can
// never lock a school out of the app.
export async function GET(req: Request) {
  const auth = getAuthUser(req);
  if (!auth || !["schooladmin", "teacher", "parent", "student"].includes(auth.role)) return fail("Unauthorized.", 401);
  try {
    await connectDB();
    const modules = await allowedModules(String(auth.schoolId));
    return ok({ data: { modules } }, 200);
  } catch (err) {
    console.error("[subscriptions] access check failed", err);
    return ok({ data: { modules: null } });
  }
}
