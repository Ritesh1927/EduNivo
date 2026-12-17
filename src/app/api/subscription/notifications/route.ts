import { connectDB } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { handleError, ok } from "@/lib/subscriptions/http";
import { SubNotification } from "@/models/subscriptions/SubNotification";

// PATCH -- mark this school's subscription notices read.
export async function PATCH(req: Request) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    await SubNotification.updateMany({ audience: "school", schoolId: gate.actor.schoolId, read: false }, { $set: { read: true } });
    return ok({ message: "Marked as read." });
  } catch (err) {
    return handleError(err, "Failed to update notifications.");
  }
}
