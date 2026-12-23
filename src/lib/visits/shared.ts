// Site visit analytics: constants and labels shared by the tracking API,
// the Super Admin Visitors page and its APIs. No server-only imports here,
// so client components can use it too.

/** Visits are deleted automatically (TTL index) once they are this old. */
export const VISIT_RETENTION_DAYS = 90;

/** A visit ends after this long with no activity; the next page view starts a new one. */
export const VISIT_IDLE_MINUTES = 30;

/** A visit counts as "active now" if it did something in the last few minutes. */
export const ACTIVE_NOW_MINUTES = 5;

/** The page journey stored per visit is capped (pageCount keeps the true total). */
export const MAX_PAGES_PER_VISIT = 100;

export const VISIT_CHANNELS = ["direct", "search", "social", "ai", "email", "referral", "campaign", "paid", "partner"] as const;
export type VisitChannel = (typeof VISIT_CHANNELS)[number];

export const CHANNEL_LABELS: Record<VisitChannel, string> = {
  direct: "Direct",
  search: "Search",
  social: "Social",
  ai: "AI assistant",
  email: "Email",
  referral: "Other website",
  campaign: "Campaign",
  paid: "Paid ads",
  partner: "Partner link",
};

export const VISIT_DEVICES = ["desktop", "mobile", "tablet"] as const;
export type VisitDevice = (typeof VISIT_DEVICES)[number];

/** "website" = the public marketing pages, "app" = the signed-in product (dashboard, logins, partner portal). */
export const VISIT_AREAS = ["website", "app"] as const;
export type VisitArea = (typeof VISIT_AREAS)[number];

const APP_PATH = /^\/(dashboard|login|partner)(\/|$)/;

export function areaOf(path: string): VisitArea {
  return APP_PATH.test(path) ? "app" : "website";
}

export const VISIT_RANGES = ["today", "7d", "30d", "90d"] as const;
export type VisitRange = (typeof VISIT_RANGES)[number];

export const RANGE_LABELS: Record<VisitRange, string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
};

/** The signed-in school account behind a visit, resolved to names for display. */
export interface VisitAccount {
  name: string;
  /** schooladmin | teacher | staff (non-teaching) | parent */
  role: string;
  roleLabel: string;
  schoolId: string;
  schoolName: string;
}
