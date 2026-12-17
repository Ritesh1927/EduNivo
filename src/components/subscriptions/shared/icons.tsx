"use client";

import {
  Award, BadgeCheck, BarChart3, BedDouble, BookOpen, Boxes, Brain, Bus, CalendarCheck, CalendarClock, ClipboardList, Contact, GraduationCap, IndianRupee,
  LayoutDashboard, Library, MessageSquare, Palette, Smartphone, Sparkles, Target, TrendingUp, UserPlus, UserRound, Users, Wallet, Webhook, Puzzle,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PackageColor } from "@/lib/subscriptions/options";

// Icon names stored on catalog features (SubFeature.icon) -> components.
export const FEATURE_ICONS: Record<string, LucideIcon> = {
  LayoutDashboard, Users, GraduationCap, UserPlus, CalendarCheck, IndianRupee, UserRound, MessageSquare, ClipboardList, BookOpen, CalendarClock, Library,
  Award, Bus, Boxes, BadgeCheck, BedDouble, Contact, Wallet, BarChart3, TrendingUp, Brain, Target, Webhook, Smartphone, Palette, Sparkles, Puzzle,
};
export const FEATURE_ICON_NAMES = Object.keys(FEATURE_ICONS);

export function FeatureIcon({ name, className }: { name: string; className?: string }) {
  const Icon = FEATURE_ICONS[name] ?? Sparkles;
  return <Icon className={cn("h-4 w-4", className)} aria-hidden />;
}

/** Category tints (icon chip background + text), theme-aware. */
export const CATEGORY_TINT: Record<string, string> = {
  core: "bg-primary/10 text-primary",
  academics: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
  operations: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
  finance_hr: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  insights: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  platform: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
};

/** Package colour themes for cards and headers. */
export const PACKAGE_THEME: Record<PackageColor, { gradient: string; soft: string; text: string; ring: string; dot: string }> = {
  slate: { gradient: "from-slate-700 to-slate-900", soft: "bg-slate-500/10", text: "text-slate-700 dark:text-slate-200", ring: "ring-slate-500/30", dot: "bg-slate-500" },
  blue: { gradient: "from-sky-500 to-blue-600", soft: "bg-sky-500/10", text: "text-sky-700 dark:text-sky-300", ring: "ring-sky-500/30", dot: "bg-sky-500" },
  violet: { gradient: "from-violet-500 to-indigo-600", soft: "bg-violet-500/10", text: "text-violet-700 dark:text-violet-300", ring: "ring-violet-500/30", dot: "bg-violet-500" },
  amber: { gradient: "from-amber-500 to-orange-600", soft: "bg-amber-500/12", text: "text-amber-700 dark:text-amber-300", ring: "ring-amber-500/30", dot: "bg-amber-500" },
  emerald: { gradient: "from-emerald-500 to-teal-600", soft: "bg-emerald-500/10", text: "text-emerald-700 dark:text-emerald-300", ring: "ring-emerald-500/30", dot: "bg-emerald-500" },
  rose: { gradient: "from-rose-500 to-pink-600", soft: "bg-rose-500/10", text: "text-rose-700 dark:text-rose-300", ring: "ring-rose-500/30", dot: "bg-rose-500" },
};

export function packageTheme(color: string | undefined) {
  return PACKAGE_THEME[(color as PackageColor) || "blue"] ?? PACKAGE_THEME.blue;
}
