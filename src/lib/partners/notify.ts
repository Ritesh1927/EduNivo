import type { Types } from "mongoose";
import { PartnerNotification } from "@/models/partners/PartnerNotification";

// In-app notifications for the Partner module. Fire-and-forget: a failed
// notification is logged and never fails the action that caused it.

type Id = Types.ObjectId | string;

export async function notifyInfluencer(influencerId: Id, n: { type: string; title: string; body?: string; link?: string }) {
  try {
    await PartnerNotification.create({ audience: "influencer", influencerId, type: n.type, title: n.title, body: n.body ?? "", link: n.link ?? "" });
  } catch (err) {
    console.error("[partners] notifyInfluencer failed", err);
  }
}

export async function notifyAdmins(n: { type: string; title: string; body?: string; link?: string }) {
  try {
    await PartnerNotification.create({ audience: "admin", type: n.type, title: n.title, body: n.body ?? "", link: n.link ?? "" });
  } catch (err) {
    console.error("[partners] notifyAdmins failed", err);
  }
}
