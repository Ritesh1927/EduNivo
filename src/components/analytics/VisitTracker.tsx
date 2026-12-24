"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// First-party visit analytics for the Super Admin Visitors page: one POST to
// /api/track per page (client-side navigations included), plus a "leave"
// beacon when the tab is hidden so a one-page visit still gets a duration.
// The server works out the visit, visitor, location and device; this only
// sends what only the browser knows. Renders nothing.
//
// Not sent at all: the Super Admin console, any browser signed in to it (the
// platform team's own browsing), automated browsers, and prerendered pages
// the visitor never actually opened.

const DASHBOARD_TOKEN_KEY = "edunivo_token";
const SUPER_ADMIN_TOKEN_KEY = "edunivo_superadmin_token";
const ENDPOINT = "/api/track";

function shouldSkip(path: string): boolean {
  if (navigator.webdriver || path.startsWith("/super-admin")) return true;
  try {
    return !!localStorage.getItem(SUPER_ADMIN_TOKEN_KEY);
  } catch {
    return false;
  }
}

function sameOriginReferrer(ref: string): boolean {
  try {
    return new URL(ref).origin === window.location.origin;
  } catch {
    return true;
  }
}

function pageView(path: string) {
  const params = new URLSearchParams(window.location.search);
  const utm = {
    source: params.get("utm_source") || undefined,
    medium: params.get("utm_medium") || undefined,
    campaign: params.get("utm_campaign") || undefined,
    term: params.get("utm_term") || undefined,
    content: params.get("utm_content") || undefined,
  };
  const referrer = document.referrer && !sameOriginReferrer(document.referrer) ? document.referrer : undefined;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone = undefined;
  }
  return {
    t: "view",
    p: path,
    r: referrer,
    u: Object.values(utm).some(Boolean) ? utm : undefined,
    ref: params.get("ref") || undefined,
    sc: `${window.screen.width}x${window.screen.height}`,
    l: navigator.language,
    tz: timezone,
    pwa: standalone,
    mt: navigator.maxTouchPoints || 0,
  };
}

function send(path: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    // Tags the visit with the signed-in school account, if any.
    const token = localStorage.getItem(DASHBOARD_TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // storage blocked: send anonymously
  }
  fetch(ENDPOINT, { method: "POST", headers, body: JSON.stringify(pageView(path)), keepalive: true, credentials: "same-origin" }).catch(() => {});
}

export function VisitTracker() {
  const pathname = usePathname();
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname === lastSent.current) return;
    lastSent.current = pathname;
    if (shouldSkip(pathname)) return;
    // A page the browser prerendered counts only once the visitor opens it.
    const doc = document as Document & { prerendering?: boolean };
    if (doc.prerendering) {
      const onActivate = () => send(pathname);
      document.addEventListener("prerenderingchange", onActivate, { once: true });
      return () => document.removeEventListener("prerenderingchange", onActivate);
    }
    send(pathname);
  }, [pathname]);

  useEffect(() => {
    let lastLeave = 0;
    const leave = () => {
      // visibilitychange and pagehide often both fire for one exit.
      if (Date.now() - lastLeave < 1000) return;
      const path = window.location.pathname;
      if (shouldSkip(path)) return;
      lastLeave = Date.now();
      try {
        navigator.sendBeacon?.(ENDPOINT, JSON.stringify({ t: "leave", p: path }));
      } catch {
        // best effort
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave();
    };
    // Safari can fire pagehide while the page still reports itself visible.
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
    };
  }, []);

  return null;
}
