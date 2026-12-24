"use client";

import type { CSSProperties } from "react";
import {
  AppWindow, Award, BadgeCheck, BarChart3, BedDouble, BookMarked, BookOpen, Boxes, Brain, Building2, Bus, CalendarCheck, CalendarClock, ClipboardList, Contact,
  Crown, DatabaseBackup, FileCheck, Gem, Gift, Globe, GraduationCap, IdCard, IndianRupee, Layers, LayoutDashboard, LayoutGrid, Library, LockKeyhole, Mail, MapPin,
  Megaphone, MessageSquare, MessageSquareText, MessagesSquare, Palette, PenTool, Plug, Puzzle, QrCode, Rocket, ScrollText, Shield, ShieldCheck, Smartphone, Sparkles,
  Star, TabletSmartphone, Target, TrendingUp, Trophy, UserPlus, UserRound, Users, Video, Wallet, Webhook, Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { HEX_COLOR_RE, type CategoryTone, type PackageColor } from "@/lib/subscriptions/options";

// Icon names stored on catalog features (SubFeature.icon) and packages -> components.
export const FEATURE_ICONS: Record<string, LucideIcon> = {
  LayoutDashboard, Users, GraduationCap, UserPlus, CalendarCheck, IndianRupee, UserRound, MessageSquare, ClipboardList, BookOpen, CalendarClock, Library,
  Award, Bus, Boxes, BadgeCheck, BedDouble, Contact, Wallet, BarChart3, TrendingUp, Brain, Target, Webhook, Smartphone, Palette, Sparkles, Puzzle,
  FileCheck, Video, IdCard, MapPin, BookMarked, QrCode, Building2, MessageSquareText, Mail, MessagesSquare, LayoutGrid, TabletSmartphone, AppWindow, Plug,
  ShieldCheck, ScrollText, DatabaseBackup, LockKeyhole, Globe, Megaphone, PenTool, Gift,
};
export const FEATURE_ICON_NAMES = Object.keys(FEATURE_ICONS);
const PACKAGE_ICONS: Record<string, LucideIcon> = { Sparkles, Rocket, Crown, Gem, Star, Zap, Shield, Layers, Building2, GraduationCap, Trophy, Award };

export function FeatureIcon({ name, className }: { name: string; className?: string }) {
  const Icon = FEATURE_ICONS[name] ?? Sparkles;
  return <Icon className={cn("h-4 w-4", className)} aria-hidden />;
}

/** A package's icon: the uploaded image when there is one, else its lucide icon. */
export function PackageIcon({ icon, image, className }: { icon?: string; image?: string; className?: string }) {
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element -- small inline data: URL uploaded by the Super Admin
    return <img src={image} alt="" className={cn("h-5 w-5 rounded object-contain", className)} />;
  }
  const Icon = PACKAGE_ICONS[icon || ""] ?? FEATURE_ICONS[icon || ""] ?? Sparkles;
  return <Icon className={cn("h-5 w-5", className)} aria-hidden />;
}

/** Category colour chips (icon background + text), theme-aware. */
export const TONE_TINT: Record<CategoryTone, string> = {
  indigo: "bg-primary/10 text-primary",
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
  amber: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  rose: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
  teal: "bg-teal-500/10 text-teal-600 dark:text-teal-300",
  fuchsia: "bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300",
  orange: "bg-orange-500/10 text-orange-600 dark:text-orange-300",
  slate: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
};
export const TONE_DOT: Record<CategoryTone, string> = {
  indigo: "bg-primary", violet: "bg-violet-500", sky: "bg-sky-500", amber: "bg-amber-500", emerald: "bg-emerald-500",
  rose: "bg-rose-500", teal: "bg-teal-500", fuchsia: "bg-fuchsia-500", orange: "bg-orange-500", slate: "bg-slate-500",
};
/** Tints for the seeded category keys, used until the live category list is loaded. */
const DEFAULT_CATEGORY_TONE: Record<string, CategoryTone> = {
  core: "indigo", academics: "violet", operations: "sky", finance_hr: "amber", communication: "teal", ai: "fuchsia",
  insights: "emerald", apps: "orange", integrations: "slate", security: "rose", platform: "rose",
};

/** Chip tint for a feature's category: the category's chosen colour, else the seeded default. */
export function categoryTint(key: string, categories?: { key: string; color: CategoryTone }[]): string {
  const tone = categories?.find((c) => c.key === key)?.color ?? DEFAULT_CATEGORY_TONE[key] ?? "slate";
  return TONE_TINT[tone] ?? TONE_TINT.slate;
}
/** @deprecated use categoryTint(key, categories) so Super Admin colour choices apply. */
export const CATEGORY_TINT: Record<string, string> = Object.fromEntries(Object.entries(DEFAULT_CATEGORY_TONE).map(([k, t]) => [k, TONE_TINT[t]]));

/** Package colour themes for cards and headers. */
export const PACKAGE_THEME: Record<PackageColor, { gradient: string; soft: string; text: string; ring: string; dot: string }> = {
  slate: { gradient: "from-slate-700 to-slate-900", soft: "bg-slate-500/10", text: "text-slate-700 dark:text-slate-200", ring: "ring-slate-500/30", dot: "bg-slate-500" },
  blue: { gradient: "from-sky-500 to-blue-600", soft: "bg-sky-500/10", text: "text-sky-700 dark:text-sky-300", ring: "ring-sky-500/30", dot: "bg-sky-500" },
  violet: { gradient: "from-violet-500 to-indigo-600", soft: "bg-violet-500/10", text: "text-violet-700 dark:text-violet-300", ring: "ring-violet-500/30", dot: "bg-violet-500" },
  amber: { gradient: "from-amber-500 to-orange-600", soft: "bg-amber-500/12", text: "text-amber-700 dark:text-amber-300", ring: "ring-amber-500/30", dot: "bg-amber-500" },
  emerald: { gradient: "from-emerald-500 to-teal-600", soft: "bg-emerald-500/10", text: "text-emerald-700 dark:text-emerald-300", ring: "ring-emerald-500/30", dot: "bg-emerald-500" },
  rose: { gradient: "from-rose-500 to-pink-600", soft: "bg-rose-500/10", text: "text-rose-700 dark:text-rose-300", ring: "ring-rose-500/30", dot: "bg-rose-500" },
  teal: { gradient: "from-teal-500 to-cyan-600", soft: "bg-teal-500/10", text: "text-teal-700 dark:text-teal-300", ring: "ring-teal-500/30", dot: "bg-teal-500" },
  indigo: { gradient: "from-indigo-500 to-blue-700", soft: "bg-indigo-500/10", text: "text-indigo-700 dark:text-indigo-300", ring: "ring-indigo-500/30", dot: "bg-indigo-500" },
  fuchsia: { gradient: "from-fuchsia-500 to-purple-600", soft: "bg-fuchsia-500/10", text: "text-fuchsia-700 dark:text-fuchsia-300", ring: "ring-fuchsia-500/30", dot: "bg-fuchsia-500" },
  orange: { gradient: "from-orange-500 to-red-500", soft: "bg-orange-500/10", text: "text-orange-700 dark:text-orange-300", ring: "ring-orange-500/30", dot: "bg-orange-500" },
};

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 + amount))));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Theme for a package colour: a preset name, or any custom #rrggbb. Spread
 * `gradient` into className and `style` onto the same element.
 */
export function packageTheme(color: string | undefined): { gradient: string; style?: CSSProperties; soft: string; text: string; ring: string; dot: string; dotStyle?: CSSProperties } {
  if (color && HEX_COLOR_RE.test(color)) {
    return {
      gradient: "",
      style: { backgroundImage: `linear-gradient(135deg, ${color}, ${shade(color, -0.28)})` },
      soft: "bg-muted",
      text: "text-foreground",
      ring: "ring-border",
      dot: "",
      dotStyle: { backgroundColor: color },
    };
  }
  return PACKAGE_THEME[(color as PackageColor) || "blue"] ?? PACKAGE_THEME.blue;
}
