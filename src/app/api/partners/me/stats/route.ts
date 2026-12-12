import { requirePartner } from "@/lib/partners/auth";
import { getInfluencerStats } from "@/lib/partners/analytics";
import { handleError, ok } from "@/lib/partners/http";

// GET /api/partners/me/stats -- the partner's own funnel, money, trend and leaderboard rank.
export async function GET(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    return ok({ data: await getInfluencerStats(gate.influencer._id) });
  } catch (err) {
    return handleError(err, "Failed to load your stats.");
  }
}
