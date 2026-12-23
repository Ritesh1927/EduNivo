import mongoose, { Schema, type Model, type Types } from "mongoose";
import { VISIT_AREAS, VISIT_CHANNELS, VISIT_DEVICES, VISIT_RETENTION_DAYS, type VisitArea, type VisitChannel, type VisitDevice } from "@/lib/visits/shared";

// One document per visit (a browsing session: page views with no gap longer
// than VISIT_IDLE_MINUTES), written by POST /api/track from every page of the
// website and the app. Read only by the Super Admin Visitors page. The TTL
// index on startedAt deletes visits once they are VISIT_RETENTION_DAYS old,
// so the collection never grows without bound.
export interface ISiteVisit {
  _id: Types.ObjectId;
  /** Random id from the rolling visit cookie (edunivo_vs); one per visit. */
  sessionKey: string;
  /** Anonymous first-party visitor id (edunivo_vid cookie, shared with partner referral tracking). */
  visitorId: string;
  startedAt: Date;
  lastSeenAt: Date;
  entryPath: string;
  exitPath: string;
  /** True page-view total; `pages` keeps only the first MAX_PAGES_PER_VISIT. */
  pageCount: number;
  pages: { path: string; at: Date }[];
  areas: VisitArea[];
  /** How the visit arrived: a channel plus a readable name (e.g. search / "Google"). */
  source: VisitChannel;
  sourceName: string;
  referrer: string;
  utm: { source: string; medium: string; campaign: string; term: string; content: string };
  ip: string;
  /** ISO 3166-1 alpha-2 code, from the server's IP geolocation (nginx on the VPS, Vercel's edge on Vercel). */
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
  /** Opened from the installed EduNivo app (PWA, standalone display mode). */
  pwa: boolean;
  /** The visitor had an earlier visit (within the retention window). */
  returning: boolean;
  /** The signed-in school account, when the visit carried a valid dashboard token. Names are resolved when displayed. */
  user: { id: Types.ObjectId | null; role: string; schoolId: Types.ObjectId | null } | null;
}

const str = { type: String, default: "" };

const siteVisitSchema = new Schema<ISiteVisit>(
  {
    sessionKey: { type: String, required: true },
    visitorId: { type: String, required: true },
    startedAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },
    entryPath: str,
    exitPath: str,
    pageCount: { type: Number, default: 0 },
    // Capped at MAX_PAGES_PER_VISIT by the $push/$slice in POST /api/track.
    pages: { type: [{ _id: false, path: String, at: Date }], default: [] },
    areas: { type: [{ type: String, enum: VISIT_AREAS }], default: [] },
    source: { type: String, enum: VISIT_CHANNELS, default: "direct" },
    sourceName: str,
    referrer: str,
    utm: {
      source: str,
      medium: str,
      campaign: str,
      term: str,
      content: str,
    },
    ip: str,
    country: str,
    region: str,
    city: str,
    device: { type: String, enum: VISIT_DEVICES, default: "desktop" },
    browser: str,
    browserVersion: str,
    os: str,
    osVersion: str,
    deviceModel: str,
    userAgent: str,
    screen: str,
    language: str,
    timezone: str,
    pwa: { type: Boolean, default: false },
    returning: { type: Boolean, default: false },
    user: {
      type: new Schema({ id: { type: Schema.Types.ObjectId, default: null }, role: str, schoolId: { type: Schema.Types.ObjectId, default: null } }, { _id: false }),
      default: null,
    },
  },
  { versionKey: false },
);

siteVisitSchema.index({ sessionKey: 1 }, { unique: true });
// Retention: MongoDB's TTL monitor deletes a visit once startedAt is this old.
// Also serves every date-range query and the newest-first log.
siteVisitSchema.index({ startedAt: 1 }, { expireAfterSeconds: VISIT_RETENTION_DAYS * 86_400 });
siteVisitSchema.index({ visitorId: 1, startedAt: -1 });
siteVisitSchema.index({ lastSeenAt: -1 });

export const SiteVisit: Model<ISiteVisit> = mongoose.models.SiteVisit || mongoose.model<ISiteVisit>("SiteVisit", siteVisitSchema);
