import type { Types } from "mongoose";
import { Admin } from "@/models/Admin";
import { Parent } from "@/models/Parent";
import { Teacher } from "@/models/Teacher";
import { VISIT_AREAS, VISIT_RANGES, type VisitAccount, type VisitArea, type VisitRange } from "@/lib/visits/shared";

// Server-side helpers for the Super Admin Visitors APIs: date ranges (whole
// IST days, where the team works), filters, and turning a visit's signed-in
// account ids into names.

export const IST = "Asia/Kolkata";
const DAY_MS = 86_400_000;

/** Midnight IST, `daysAgo` days before today. */
export function istMidnight(daysAgo = 0, now = new Date()): Date {
  const today = now.toLocaleDateString("en-CA", { timeZone: IST });
  return new Date(new Date(`${today}T00:00:00+05:30`).getTime() - daysAgo * DAY_MS);
}

export function parseRange(v: string | null): VisitRange {
  return (VISIT_RANGES as readonly string[]).includes(v ?? "") ? (v as VisitRange) : "30d";
}

export function parseArea(v: string | null): VisitArea | "all" {
  return (VISIT_AREAS as readonly string[]).includes(v ?? "") ? (v as VisitArea) : "all";
}

const RANGE_DAYS: Record<VisitRange, number> = { today: 1, "7d": 7, "30d": 30, "90d": 90 };

/**
 * The range as whole IST days ending now, plus the same stretch one period
 * earlier (cut at the same time of day, so "today so far" compares with
 * "yesterday up to now"). None for 90 days: older visits are already gone.
 */
export function rangeBounds(range: VisitRange, now = new Date()) {
  const days = RANGE_DAYS[range];
  const from = istMidnight(days - 1, now);
  const previous = range === "90d" ? null : { from: new Date(from.getTime() - days * DAY_MS), to: new Date(now.getTime() - days * DAY_MS) };
  return { days, from, to: now, previous };
}

export function areaFilter(area: VisitArea | "all"): Record<string, unknown> {
  return area === "all" ? {} : { areas: area };
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let countryIndex: Map<string, string> | null = null;
/** ISO codes whose English country name matches (so "india" finds IN). */
export function countryCodesMatching(rx: RegExp): string[] {
  if (!countryIndex) {
    countryIndex = new Map();
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    for (let a = 65; a <= 90; a++) {
      for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        try {
          const name = names.of(code);
          if (name && name !== code) countryIndex.set(code, name);
        } catch {
          // not a region code
        }
      }
    }
  }
  return [...countryIndex].filter(([, name]) => rx.test(name)).map(([code]) => code);
}

type VisitUser = { id?: Types.ObjectId | string | null; role?: string; schoolId?: Types.ObjectId | string | null } | null | undefined;

/** Looks up names for a batch of visits' accounts in four queries at most. */
export async function accountResolver(users: VisitUser[]): Promise<(u: VisitUser) => VisitAccount | null> {
  const adminIds = new Set<string>();
  const teacherIds = new Set<string>();
  const parentIds = new Set<string>();
  for (const u of users) {
    if (!u?.id) continue;
    if (u.schoolId) adminIds.add(String(u.schoolId));
    if (u.role === "schooladmin") adminIds.add(String(u.id));
    else if (u.role === "teacher") teacherIds.add(String(u.id));
    else if (u.role === "parent") parentIds.add(String(u.id));
  }
  const [admins, teachers, parents] = await Promise.all([
    adminIds.size ? Admin.find({ _id: { $in: [...adminIds] } }).select("name schoolName").lean() : [],
    teacherIds.size ? Teacher.find({ _id: { $in: [...teacherIds] } }).select("name staffType").lean() : [],
    parentIds.size ? Parent.find({ _id: { $in: [...parentIds] } }).select("name").lean() : [],
  ]);
  const admin = new Map(admins.map((a) => [String(a._id), a]));
  const teacher = new Map(teachers.map((t) => [String(t._id), t]));
  const parent = new Map(parents.map((p) => [String(p._id), p]));

  return (u) => {
    if (!u?.id) return null;
    const id = String(u.id);
    const schoolId = u.schoolId ? String(u.schoolId) : "";
    const schoolName = admin.get(schoolId)?.schoolName ?? "";
    if (u.role === "schooladmin") return { name: admin.get(id)?.name || "Deleted account", role: "schooladmin", roleLabel: "School admin", schoolId, schoolName };
    if (u.role === "teacher") {
      const t = teacher.get(id);
      const staff = t?.staffType === "non-teaching";
      return { name: t?.name || "Deleted account", role: staff ? "staff" : "teacher", roleLabel: staff ? "Staff" : "Teacher", schoolId, schoolName };
    }
    if (u.role === "parent") return { name: parent.get(id)?.name || "Deleted account", role: "parent", roleLabel: "Parent", schoolId, schoolName };
    return null;
  };
}
