import { Building2, CalendarDays, Gift, MonitorPlay, PenLine, Timer, type LucideIcon } from "lucide-react";
import { CODE_REQUEST_LABELS, PLATFORM_OPTIONS, type CodeRequestType } from "@/lib/partners/options";

// Icons, colours and one-line summaries for promo code requests,
// shared by the Partner Portal and the Super Admin review queue.

export const CODE_REQUEST_META: Record<CodeRequestType, { label: string; description: string; icon: LucideIcon; tint: string }> = {
  channel: { ...CODE_REQUEST_LABELS.channel, icon: MonitorPlay, tint: "bg-sky-500/10 text-sky-600 ring-sky-500/20" },
  event: { ...CODE_REQUEST_LABELS.event, icon: CalendarDays, tint: "bg-violet-500/10 text-violet-600 ring-violet-500/20" },
  seasonal: { ...CODE_REQUEST_LABELS.seasonal, icon: Timer, tint: "bg-amber-500/12 text-amber-600 ring-amber-500/25" },
  group: { ...CODE_REQUEST_LABELS.group, icon: Building2, tint: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20" },
  vanity: { ...CODE_REQUEST_LABELS.vanity, icon: PenLine, tint: "bg-indigo-500/10 text-indigo-600 ring-indigo-500/20" },
  other: { ...CODE_REQUEST_LABELS.other, icon: Gift, tint: "bg-rose-500/10 text-rose-600 ring-rose-500/20" },
};

export interface CodeRequestRecord {
  _id: string;
  requestNo: string;
  type: CodeRequestType;
  preferredCode: string;
  platform: string;
  eventName: string;
  eventDate: string | null;
  discountPercent: number | null;
  validUntil: string | null;
  expectedSchools: number | null;
  message: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  adminNote: string;
  code: string;
  reviewedAt: string | null;
  reviewedByName?: string;
  createdAt: string;
}

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export const platformLabel = (v: string) => PLATFORM_OPTIONS.find((p) => p.value === v)?.label ?? v;

/** Short facts about what was asked for, e.g. ["YouTube", "Wants 15% off", "Until 31 Mar 2027"]. */
export function requestFacts(r: Pick<CodeRequestRecord, "platform" | "eventName" | "eventDate" | "discountPercent" | "validUntil" | "expectedSchools">): string[] {
  const out: string[] = [];
  if (r.platform) out.push(platformLabel(r.platform));
  if (r.eventName) out.push(r.eventDate ? `${r.eventName} · ${day(r.eventDate)}` : r.eventName);
  if (r.expectedSchools) out.push(`${r.expectedSchools} school${r.expectedSchools === 1 ? "" : "s"}`);
  if (r.discountPercent != null) out.push(`Wants ${r.discountPercent}% off`);
  if (r.validUntil) out.push(`Until ${day(r.validUntil)}`);
  return out;
}
