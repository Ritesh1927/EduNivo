"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Check, Copy, GraduationCap, LayoutDashboard, LogOut, TicketPercent, UserRound, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageLoader } from "@/components/PageLoader";
import { cn } from "@/lib/utils";
import { clearPartnerSession, getPartnerToken, getPartnerUser, PARTNER_UNREAD_EVENT, partnerRequest, type PartnerUser } from "@/lib/partners/portalClient";
import { initialsOf, SurfaceTexture } from "@/components/partners/portal/ui";
import type { PortalMe } from "@/components/partners/portal/types";

// Partner Portal shell: auth guard, sidebar (desktop), top bar, bottom tab
// bar (phones). Partners only ever see their own data here (every API
// scopes by the signed-in partner).

const NAV = [
  { href: "/partner", label: "Dashboard", short: "Home", icon: LayoutDashboard, exact: true },
  { href: "/partner/codes", label: "Promo codes", short: "Codes", icon: TicketPercent },
  { href: "/partner/earnings", label: "Earnings", short: "Earnings", icon: Wallet },
  { href: "/partner/notifications", label: "Notifications", short: "Alerts", icon: Bell, badge: true },
  { href: "/partner/profile", label: "Profile", short: "Profile", icon: UserRound },
];

export default function PartnerPortalLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<PartnerUser | null>(null);
  const [unread, setUnread] = useState(0);
  const [code, setCode] = useState<{ code: string; link: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!getPartnerToken()) {
      router.replace("/partner/login");
      return;
    }
    if (getPartnerUser()?.mustChangePassword) {
      router.replace("/partner/set-password");
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the stored session on mount
    setUser(getPartnerUser());
  }, [router, pathname]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const load = () =>
      partnerRequest<{ unread: number }>("/partners/me/notifications?limit=1")
        .then((j) => !cancelled && setUnread(j.unread))
        .catch(() => {});
    load();
    partnerRequest<{ data: PortalMe }>("/partners/me")
      .then((j) => {
        if (cancelled) return;
        const c = j.data.codes.find((x) => x.status === "active") ?? j.data.codes[0];
        setCode(c ? { code: c.code, link: c.link } : null);
      })
      .catch(() => {});
    const interval = setInterval(load, 60_000);
    window.addEventListener(PARTNER_UNREAD_EVENT, load);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener(PARTNER_UNREAD_EVENT, load);
    };
  }, [user]);

  if (!user) return <PageLoader fullScreen />;

  const logout = () => {
    clearPartnerSession();
    router.replace("/partner/login");
  };
  const copyLink = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy", { description: code.link });
    }
  };
  const isActive = (n: (typeof NAV)[number]) => (n.exact ? pathname === n.href : pathname.startsWith(n.href));
  const current = NAV.find(isActive);
  const badge = unread > 9 ? "9+" : String(unread);

  return (
    <div className="min-h-dvh bg-[#f6f6fd] text-foreground lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      {/* ---------- Sidebar (desktop) ---------- */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border/70 bg-card lg:flex">
        <Link href="/partner" className="flex items-center gap-3 px-6 pt-6 pb-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent text-white shadow-lg shadow-primary/30">
            <GraduationCap className="h-5 w-5" />
          </span>
          <span className="leading-tight">
            <span className="block font-heading text-[16px] font-bold">EduNivo</span>
            <span className="block text-[11.5px] font-medium text-muted-foreground">Partner Portal</span>
          </span>
        </Link>

        <nav aria-label="Partner Portal" className="space-y-1 px-3">
          <p className="px-3 pb-1.5 text-[10.5px] font-bold tracking-[0.08em] text-muted-foreground/70 uppercase">Menu</p>
          {NAV.map((n) => {
            const active = isActive(n);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                  active ? "bg-primary/[0.08] text-primary" : "text-foreground/70 hover:bg-muted hover:text-foreground",
                )}
              >
                {active && <span className="absolute top-2 bottom-2 -left-3 w-1 rounded-r-full bg-gradient-to-b from-primary to-accent" aria-hidden />}
                <n.icon className="h-[18px] w-[18px]" />
                <span className="flex-1">{n.label}</span>
                {n.badge && unread > 0 && <span className="rounded-full bg-destructive px-1.5 py-px text-[10.5px] font-bold text-white">{badge}</span>}
              </Link>
            );
          })}
        </nav>

        {code && (
          <div className="relative mx-4 mt-6 overflow-hidden rounded-2xl bg-[radial-gradient(120%_120%_at_0%_0%,#4f46e5_0%,#312e81_55%,#1e1b4b_100%)] p-4 text-white">
            <SurfaceTexture />
            <p className="relative text-[11px] font-medium text-white/65">Your referral code</p>
            <p className="relative mt-0.5 font-heading text-[19px] font-extrabold tracking-[0.08em]">{code.code}</p>
            <Button size="sm" onClick={copyLink} className="relative mt-3 h-8 w-full rounded-lg bg-white/15 text-white ring-1 ring-white/25 hover:bg-white/25">
              {copied ? <Check /> : <Copy />} {copied ? "Link copied" : "Copy referral link"}
            </Button>
          </div>
        )}

        <div className="mt-auto border-t border-border/60 p-3">
          <div className="flex items-center gap-3 rounded-xl px-2 py-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-[12.5px] font-bold text-white">{initialsOf(user.name)}</span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-semibold">{user.name}</span>
              <span className="block truncate text-[11.5px] text-muted-foreground">{user.email}</span>
            </span>
            <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-lg text-muted-foreground hover:text-destructive" onClick={logout} aria-label="Log out" title="Log out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* ---------- Main column ---------- */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-border/60 bg-[#f6f6fd]/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
            <Link href="/partner" className="flex items-center gap-2.5 lg:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-white shadow-md shadow-primary/25"><GraduationCap className="h-5 w-5" /></span>
              <span className="font-heading text-[15px] font-bold">EduNivo <span className="font-medium text-muted-foreground">Partners</span></span>
            </Link>
            <p className="hidden font-heading text-[15px] font-bold text-foreground lg:block">{current?.label ?? "Partner Portal"}</p>
            <div className="ml-auto flex items-center gap-1.5">
              <Link href="/partner/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-card hover:text-foreground">
                <Bell className="h-5 w-5" />
                {unread > 0 && <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9.5px] font-bold text-white ring-2 ring-[#f6f6fd]">{badge}</span>}
              </Link>
              <Link href="/partner/profile" aria-label="Your profile" className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-[12px] font-bold text-white ring-2 ring-white">
                {initialsOf(user.name)}
              </Link>
              <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl text-muted-foreground lg:hidden" onClick={logout} aria-label="Log out">
                <LogOut className="h-[18px] w-[18px]" />
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">{children}</main>
      </div>

      {/* ---------- Bottom tab bar (phones / tablets) ---------- */}
      <nav aria-label="Partner Portal" className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.map((n) => {
            const active = isActive(n);
            return (
              <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition-colors", active ? "text-primary" : "text-muted-foreground")}>
                {active && <span className="absolute top-0 h-0.5 w-10 rounded-b-full bg-gradient-to-r from-primary to-accent" aria-hidden />}
                <span className="relative">
                  <n.icon className="h-[21px] w-[21px]" />
                  {n.badge && unread > 0 && <span className="absolute -top-1.5 -right-2.5 rounded-full bg-destructive px-1 text-[9px] leading-[14px] font-bold text-white ring-2 ring-card">{badge}</span>}
                </span>
                {n.short}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
