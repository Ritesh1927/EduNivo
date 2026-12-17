import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { handleError, ok } from "@/lib/subscriptions/http";
import { SubNotification } from "@/models/subscriptions/SubNotification";

// GET -- latest admin notices; PATCH -- mark them all read.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const [rows, unread] = await Promise.all([
      SubNotification.find({ audience: "admin" }).sort({ createdAt: -1 }).limit(30).lean(),
      SubNotification.countDocuments({ audience: "admin", read: false }),
    ]);
    return ok({ data: rows, unread });
  } catch (err) {
    return handleError(err, "Failed to load notifications.");
  }
}

export async function PATCH(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    await SubNotification.updateMany({ audience: "admin", read: false }, { $set: { read: true } });
    return ok({ message: "All caught up." });
  } catch (err) {
    return handleError(err, "Failed to update notifications.");
  }
}
