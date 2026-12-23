import {
  BadgeIndianRupee, Handshake, Link2, Mail, Megaphone, Monitor, MousePointerClick, Search, Share2, Smartphone, Sparkles, Tablet, type LucideIcon,
} from "lucide-react";
import { CHANNEL_LABELS, type VisitAccount, type VisitChannel, type VisitDevice } from "@/lib/visits/shared";

// Types and display helpers shared by the Super Admin Visitors page and its
// pieces. Dates and times are always shown in IST, where the team works.

export interface VisitRow {
  _id: string;
  visitorId: string;
  startedAt: string;
  lastSeenAt: string;
  entryPath: string;
  exitPath: string;
  pageCount: number;
  areas: string[];
  source: VisitChannel;
  sourceName: string;
  referrer: string;
  utm: { source: string; medium: string; campaign: string; term: string; content: string };
  ip: string;
  country: string;
  region: string;
  city: string;
  device: VisitDevice;
  browser: string;
  browserVersion: string;
  os: string;
  osVersion: string;
  deviceModel: string;
  userAgent: string;
  screen: string;
  language: string;
  timezone: string;
  pwa: boolean;
  returning: boolean;
  account: VisitAccount | null;
}

export interface VisitDetail extends VisitRow {
  pages: { path: string; at: string }[];
}

const IST = "Asia/Kolkata";
export const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST });
export const fmtTime = (d: string | Date) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: IST });
export const fmtTimeSec = (d: string | Date) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true, timeZone: IST });
export const fmtDay = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { weekday: "long", timeZone: IST });

export const fmtNumber = (n: number) => n.toLocaleString("en-IN");
export const fmtPct = (x: number) => `${Math.round(x * 100)}%`;

/** "45s", "3m 20s", "1h 05m". */
export function fmtDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m}m ${s % 60}s` : `${m}m`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export const visitSeconds = (v: { startedAt: string; lastSeenAt: string }) => (new Date(v.lastSeenAt).getTime() - new Date(v.startedAt).getTime()) / 1000;

/** Short, stable label for an anonymous visitor ("Visitor 3F9A2C"). */
export const visitorLabel = (visitorId: string) => `Visitor ${visitorId.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

let regionNames: Intl.DisplayNames | null = null;
let languageNames: Intl.DisplayNames | null = null;

export function countryName(code: string): string {
  if (!code) return "Unknown";
  try {
    regionNames ??= new Intl.DisplayNames(["en"], { type: "region" });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

export function languageName(tag: string): string {
  if (!tag) return "";
  try {
    languageNames ??= new Intl.DisplayNames(["en"], { type: "language" });
    return languageNames.of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/** "Pune, Maharashtra" (or "" when the location is unknown). */
export const placeLabel = (v: { city: string; region: string }) => [v.city, v.region].filter(Boolean).join(", ");

export function locationLabel(v: { city: string; region: string; country: string }): string {
  const place = placeLabel(v);
  if (!v.country) return place || "Unknown";
  return place ? `${place}, ${countryName(v.country)}` : countryName(v.country);
}

export const CHANNEL_ICONS: Record<VisitChannel, LucideIcon> = {
  direct: MousePointerClick,
  search: Search,
  social: Share2,
  ai: Sparkles,
  email: Mail,
  referral: Link2,
  campaign: Megaphone,
  paid: BadgeIndianRupee,
  partner: Handshake,
};

export const DEVICE_ICONS: Record<VisitDevice, LucideIcon> = { desktop: Monitor, mobile: Smartphone, tablet: Tablet };
export const DEVICE_LABELS: Record<VisitDevice, string> = { desktop: "Desktop", mobile: "Mobile", tablet: "Tablet" };

/** "Google" for search, "Direct" for direct, a partner code with its channel name. */
export function sourceLabel(v: { source: VisitChannel; sourceName: string }): string {
  if (!v.sourceName) return CHANNEL_LABELS[v.source] ?? v.source;
  return v.source === "partner" ? `Partner code ${v.sourceName}` : v.sourceName;
}

export const browserLabel = (v: { browser: string; browserVersion: string }) => (v.browser ? `${v.browser}${v.browserVersion ? ` ${v.browserVersion}` : ""}` : "Unknown browser");
export const osLabel = (v: { os: string; osVersion: string }) => (v.os ? `${v.os}${v.osVersion ? ` ${v.osVersion}` : ""}` : "Unknown OS");
