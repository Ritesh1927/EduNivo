import { UAParser } from "ua-parser-js";
import { isBot } from "ua-parser-js/bot-detection";
import { getClientIp } from "@/lib/rateLimit";
import type { VisitChannel, VisitDevice } from "@/lib/visits/shared";

// Server-side helpers for POST /api/track: what to record, and how to
// describe a visit (source, location, device) from the request.

/** On in production builds; VISIT_TRACKING=on|off overrides (e.g. to test locally, or to pause tracking). */
export function trackingEnabled(): boolean {
  const flag = (process.env.VISIT_TRACKING || "").trim().toLowerCase();
  if (["off", "0", "false", "no"].includes(flag)) return false;
  if (["on", "1", "true", "yes"].includes(flag)) return true;
  return process.env.NODE_ENV === "production";
}

// ---- Who not to count --------------------------------------------------------

// isBot covers crawlers, link-preview fetchers, AI bots and HTTP libraries;
// this adds the browser-automation tools it lets through.
const AUTOMATION_UA = /headless|phantomjs|selenium|webdriver|puppeteer|playwright|cypress/i;

export function isAutomatedAgent(ua: string): boolean {
  if (ua.length < 20) return true;
  if (AUTOMATION_UA.test(ua)) return true;
  try {
    return isBot(ua);
  } catch {
    return false;
  }
}

/** Pathname only: never the query string or hash (reset links and the like carry tokens there). */
export function cleanPath(raw: string): string | null {
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  let p = raw.split(/[?#]/)[0];
  try {
    p = decodeURI(p);
  } catch {
    // keep it percent-encoded
  }
  p = p.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\/{2,}/g, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p.slice(0, 200) || "/";
}

/** The Super Admin console, API routes and files are never recorded. */
export function isUntrackedPath(p: string): boolean {
  return /^\/(super-admin|api|_next)(\/|$)/.test(p) || /\.[a-z\d]{2,5}$/i.test(p);
}

/** Same-site request from a browser (blocks other sites posting fake visits through a visitor's browser). */
export function isSameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === requestHost(req);
  } catch {
    return false;
  }
}

function requestHost(req: Request): string {
  return (req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host).split(",")[0].trim().toLowerCase();
}

// ---- Abuse limits (per process, in memory) ------------------------------------

// Page views are frequent, so a Mongo-backed counter (checkRateLimit) would
// double the writes for every view. A per-process window is enough to stop
// one source flooding the collection; generous because a whole school can
// share one public IP.
const buckets = new Map<string, { n: number; reset: number }>();

export function overLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const hit = buckets.get(key);
  if (!hit || hit.reset <= now) {
    if (buckets.size > 20_000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    buckets.set(key, { n: 1, reset: now + windowMs });
    return false;
  }
  hit.n += 1;
  return hit.n > max;
}

// ---- Where the visitor is ------------------------------------------------------

/**
 * The visitor's IP. Behind nginx on the VPS, X-Real-IP is set from the TCP
 * peer, so it can't be spoofed (the first X-Forwarded-For entry can: nginx
 * appends to whatever the client sent). Vercel sets both itself.
 */
export function visitorIp(req: Request): string {
  const ip = (req.headers.get("x-real-ip") || getClientIp(req)).trim();
  return ip.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, "").slice(0, 45);
}

/**
 * nginx passes the GeoIP names as raw UTF-8 bytes, which Node reads as
 * Latin-1 ("SÃ£o" for "São"), and Next.js re-encodes the header once more on
 * its way to the route (measured: "São" arrives two layers deep). Unwrap
 * layers while the bytes still form valid UTF-8; a properly decoded name
 * stops at once, because its Latin-1 bytes aren't valid UTF-8.
 */
function utf8Header(v: string | null): string {
  if (!v) return "";
  let out = v;
  for (let i = 0; i < 3 && /[\u0080-\u00ff]/.test(out) && !/[\u0100-\uffff]/.test(out); i++) {
    const decoded = Buffer.from(out, "latin1").toString("utf8");
    if (decoded.includes("\uFFFD") || decoded === out) break;
    out = decoded;
  }
  return out;
}

/** Vercel URL-encodes non-ASCII city names. */
function uriHeader(v: string | null): string {
  if (!v) return "";
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

const tidy = (s: string, max = 80) => s.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);

/**
 * Approximate location, looked up by the server in front of the app: the
 * nginx GeoIP2 module on the VPS (X-Geo-* headers, from the DB-IP Lite
 * database, which nginx sets itself so clients can't supply them), or
 * Vercel's own edge headers when deployed there.
 */
export function geoFrom(req: Request): { country: string; region: string; city: string } {
  const h = req.headers;
  const onVercel = !!process.env.VERCEL;
  const country = ((onVercel ? h.get("x-vercel-ip-country") : h.get("x-geo-country")) || "").trim().toUpperCase();
  return {
    country: /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : "",
    region: tidy(onVercel ? uriHeader(h.get("x-vercel-ip-country-region")) : utf8Header(h.get("x-geo-region"))),
    city: tidy(onVercel ? uriHeader(h.get("x-vercel-ip-city")) : utf8Header(h.get("x-geo-city"))),
  };
}

// ---- What they're using ----------------------------------------------------------

export function parseDevice(ua: string, maxTouchPoints = 0) {
  const r = new UAParser(ua).getResult();
  let device: VisitDevice = r.device.type === "mobile" ? "mobile" : r.device.type === "tablet" ? "tablet" : "desktop";
  let os = r.os.name || "";
  let osVersion = r.os.version || "";
  // Chrome's reduced user agent reports every Android phone as model "K".
  let deviceModel = r.device.model === "K" ? "" : [r.device.vendor, r.device.model].filter(Boolean).join(" ");
  // iPads request desktop sites, so their user agent reads as a Mac; the touch screen gives them away.
  if (os === "macOS" && maxTouchPoints > 1) {
    device = "tablet";
    os = "iPadOS";
    osVersion = "";
    deviceModel = "Apple iPad";
  }
  return {
    device,
    browser: tidy((r.browser.name || "").replace(/^Mobile /, ""), 40),
    browserVersion: tidy(r.browser.major || "", 12),
    os: tidy(os, 40),
    osVersion: tidy(osVersion, 20),
    deviceModel: tidy(deviceModel, 60),
  };
}

// ---- Where they came from ----------------------------------------------------------

const KNOWN_HOSTS: { rx: RegExp; channel: VisitChannel; name: string }[] = [
  { rx: /^mail\.google\./, channel: "email", name: "Gmail" },
  { rx: /^gemini\.google\./, channel: "ai", name: "Gemini" },
  { rx: /(^|\.)google\.[a-z.]+$/, channel: "search", name: "Google" },
  { rx: /(^|\.)bing\.com$/, channel: "search", name: "Bing" },
  { rx: /(^|\.)duckduckgo\.com$/, channel: "search", name: "DuckDuckGo" },
  { rx: /^mail\.yahoo\./, channel: "email", name: "Yahoo Mail" },
  { rx: /(^|\.)yahoo\.[a-z.]+$/, channel: "search", name: "Yahoo" },
  { rx: /(^|\.)yandex\.[a-z.]+$/, channel: "search", name: "Yandex" },
  { rx: /(^|\.)baidu\.com$/, channel: "search", name: "Baidu" },
  { rx: /(^|\.)ecosia\.org$/, channel: "search", name: "Ecosia" },
  { rx: /^search\.brave\.com$/, channel: "search", name: "Brave Search" },
  { rx: /(^|\.)(chatgpt|openai)\.com$/, channel: "ai", name: "ChatGPT" },
  { rx: /(^|\.)perplexity\.ai$/, channel: "ai", name: "Perplexity" },
  { rx: /(^|\.)claude\.ai$/, channel: "ai", name: "Claude" },
  { rx: /^copilot\.microsoft\.com$/, channel: "ai", name: "Copilot" },
  { rx: /(^|\.)deepseek\.com$/, channel: "ai", name: "DeepSeek" },
  { rx: /^outlook\.(live|office|office365)\.com$/, channel: "email", name: "Outlook" },
  { rx: /(^|\.)(facebook|fb)\.com$|^fb\.me$/, channel: "social", name: "Facebook" },
  { rx: /(^|\.)instagram\.com$/, channel: "social", name: "Instagram" },
  { rx: /(^|\.)linkedin\.com$|^lnkd\.in$/, channel: "social", name: "LinkedIn" },
  { rx: /^t\.co$|(^|\.)(twitter|x)\.com$/, channel: "social", name: "X (Twitter)" },
  { rx: /(^|\.)youtube\.com$|^youtu\.be$/, channel: "social", name: "YouTube" },
  { rx: /(^|\.)whatsapp\.com$|^wa\.me$/, channel: "social", name: "WhatsApp" },
  { rx: /^t\.me$|(^|\.)telegram\.org$/, channel: "social", name: "Telegram" },
  { rx: /(^|\.)reddit\.com$/, channel: "social", name: "Reddit" },
  { rx: /(^|\.)quora\.com$/, channel: "social", name: "Quora" },
  { rx: /(^|\.)pinterest\.[a-z.]+$|^pin\.it$/, channel: "social", name: "Pinterest" },
  { rx: /(^|\.)threads\.(net|com)$/, channel: "social", name: "Threads" },
];

// Android apps report themselves as android-app://<package>.
const ANDROID_APPS: Record<string, { channel: VisitChannel; name: string }> = {
  "com.google.android.gm": { channel: "email", name: "Gmail" },
  "com.google.android.googlequicksearchbox": { channel: "search", name: "Google" },
  "com.google.android.apps.searchlite": { channel: "search", name: "Google" },
  "com.microsoft.office.outlook": { channel: "email", name: "Outlook" },
  "com.linkedin.android": { channel: "social", name: "LinkedIn" },
  "com.whatsapp": { channel: "social", name: "WhatsApp" },
  "com.whatsapp.w4b": { channel: "social", name: "WhatsApp" },
  "org.telegram.messenger": { channel: "social", name: "Telegram" },
  "com.instagram.android": { channel: "social", name: "Instagram" },
  "com.facebook.katana": { channel: "social", name: "Facebook" },
  "com.facebook.lite": { channel: "social", name: "Facebook" },
  "com.twitter.android": { channel: "social", name: "X (Twitter)" },
  "com.google.android.youtube": { channel: "social", name: "YouTube" },
};

// In-app browsers often send no referrer but name themselves in the user agent.
const IN_APP: { rx: RegExp; name: string }[] = [
  { rx: /Instagram/, name: "Instagram" },
  { rx: /FBAN|FBAV|FB_IAB|FBIOS/, name: "Facebook" },
  { rx: /LinkedInApp/, name: "LinkedIn" },
  { rx: /Snapchat/, name: "Snapchat" },
];

const UTM_NAMES: Record<string, string> = {
  google: "Google", fb: "Facebook", facebook: "Facebook", ig: "Instagram", instagram: "Instagram", linkedin: "LinkedIn",
  whatsapp: "WhatsApp", wa: "WhatsApp", youtube: "YouTube", yt: "YouTube", twitter: "X (Twitter)", x: "X (Twitter)",
  telegram: "Telegram", email: "Email", newsletter: "Newsletter", bing: "Bing",
};

export interface Utm {
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
}

/**
 * How the visit arrived. Order of precedence: a partner referral code
 * (?ref=), campaign tags (utm_*), the referring site, an in-app browser,
 * else direct. The stored referrer keeps only origin + path: query strings
 * of webmail and search pages can hold personal data.
 */
export function classifySource(input: { referrer: string; utm: Utm; ref: string; ua: string; req: Request }): { source: VisitChannel; sourceName: string; referrer: string } {
  const { utm } = input;
  let referrer = "";
  let host = "";
  if (input.referrer) {
    try {
      const u = new URL(input.referrer);
      if (u.protocol === "android-app:") {
        host = `android-app:${u.host}`;
        referrer = `android-app://${u.host}`;
      } else if (u.protocol === "http:" || u.protocol === "https:") {
        host = u.hostname.toLowerCase().replace(/^www\./, "");
        if (host === requestHost(input.req).replace(/^www\./, "").replace(/:\d+$/, "")) host = "";
        else referrer = `${u.origin}${u.pathname === "/" ? "" : u.pathname}`.slice(0, 300);
      }
    } catch {
      // unparseable referrer: treat as none
    }
  }

  if (input.ref) return { source: "partner", sourceName: input.ref.toUpperCase(), referrer };

  if (utm.source || utm.medium || utm.campaign) {
    const medium = utm.medium.toLowerCase();
    const source: VisitChannel = /^(cpc|ppc|cpm|paid|paid[-_ ]?social|paidsocial|display|banner|ads?)$/.test(medium)
      ? "paid"
      : /e-?mail|newsletter/.test(medium)
        ? "email"
        : /^(social|social[-_ ]network|sm|organic[-_ ]social)$/.test(medium)
          ? "social"
          : "campaign";
    const raw = utm.source || utm.campaign;
    return { source, sourceName: UTM_NAMES[raw.toLowerCase()] ?? raw, referrer };
  }

  if (host.startsWith("android-app:")) {
    const pkg = host.slice("android-app:".length);
    const app = ANDROID_APPS[pkg];
    return app ? { source: app.channel, sourceName: app.name, referrer } : { source: "referral", sourceName: pkg, referrer };
  }
  if (host) {
    const known = KNOWN_HOSTS.find((k) => k.rx.test(host));
    return known ? { source: known.channel, sourceName: known.name, referrer } : { source: "referral", sourceName: host, referrer };
  }

  const inApp = IN_APP.find((a) => a.rx.test(input.ua));
  if (inApp) return { source: "social", sourceName: inApp.name, referrer };
  return { source: "direct", sourceName: "", referrer };
}
