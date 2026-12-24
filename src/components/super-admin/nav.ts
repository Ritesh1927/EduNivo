import {
  BadgeIndianRupee, Building2, CreditCard, KeyRound, Layers, Package, PieChart, Puzzle, Receipt, ShoppingCart,
  Archive, Banknote, BarChart3, Bug, ClipboardList, Coins, Crown, Footprints, Handshake, Inbox, LayoutDashboard, LifeBuoy, Megaphone, School, Settings2,
  Globe, PresentationIcon, ShieldCheck, TicketPercent, TicketPlus, UsersRound, type LucideIcon,
} from "lucide-react";

// Super Admin navigation -- the single source for the sidebar, breadcrumbs
// and the command palette. Only modules that exist are listed: every entry
// is a real page backed by real APIs (no dead "coming soon" links).

export interface SaNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  description: string;
  /** Exact match only (so /super-admin doesn't light up for every page). */
  exact?: boolean;
  /** Extra paths that belong to this item (e.g. ticket detail pages). */
  matches?: RegExp;
  badge?: "ticketsUnread" | "leadsNew";
  /** Not shown in the sidebar (still used by breadcrumbs and the command palette). */
  hidden?: boolean;
}

export interface SaNavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  items: SaNavItem[];
}

export const SA_HOME: SaNavItem = {
  href: "/super-admin",
  label: "Dashboard",
  icon: LayoutDashboard,
  description: "Platform overview, KPIs and recent activity",
  exact: true,
};

export const SA_NAV_GROUPS: SaNavGroup[] = [
  {
    id: "schools",
    label: "School Management",
    icon: School,
    items: [
      { href: "/super-admin/schools", label: "Schools", icon: School, description: "Register, edit, renew and manage schools" },
      { href: "/super-admin/plans", label: "Subscription Plans", icon: Crown, description: "Pricing, free users and features per plan" },
    ],
  },
  {
    // Subscription, package & feature licensing (isolated module: components/subscriptions, lib/subscriptions).
    id: "subscriptions",
    label: "Subscription Management",
    icon: Layers,
    items: [
      { href: "/super-admin/subscriptions", label: "Dashboard", icon: LayoutDashboard, description: "Revenue, renewals and orders at a glance", exact: true },
      { href: "/super-admin/subscriptions/packages", label: "Packages", icon: Package, description: "Build, clone and publish package templates" },
      { href: "/super-admin/subscriptions/features", label: "Feature Catalog", icon: Puzzle, description: "Every sellable feature, its price and dependencies" },
      { href: "/super-admin/subscriptions/pricing", label: "School Pricing", icon: BadgeIndianRupee, description: "Negotiated package and add-on prices per school" },
      { href: "/super-admin/subscriptions/schools", label: "School Subscriptions", icon: Building2, description: "Assign, renew and manage each school's plan" },
      { href: "/super-admin/subscriptions/orders", label: "Add-on Orders", icon: ShoppingCart, description: "Add-on purchases from schools" },
      { href: "/super-admin/subscriptions/payments", label: "Payments", icon: CreditCard, description: "Every subscription and add-on transaction" },
      { href: "/super-admin/subscriptions/invoices", label: "Invoices", icon: Receipt, description: "Tax invoices, dues and receipts" },
      { href: "/super-admin/subscriptions/licenses", label: "Licenses", icon: KeyRound, description: "Feature licenses per school" },
      { href: "/super-admin/subscriptions/analytics", label: "Analytics", icon: PieChart, description: "MRR, plan mix, add-on performance and renewals" },
      { href: "/super-admin/subscriptions/settings", label: "Settings", icon: Settings2, description: "Tax, invoicing, feature access and audit log" },
    ],
  },
  {
    id: "website",
    label: "Website",
    icon: Globe,
    items: [
      {
        href: "/super-admin/leads",
        label: "Demo Requests",
        icon: PresentationIcon,
        description: "Demo requests, contact messages and newsletter sign-ups from the website",
        badge: "leadsNew",
      },
      {
        href: "/super-admin/visitors",
        label: "Visitors",
        icon: Footprints,
        description: "Who visits the website and app: traffic, sources, locations and devices (last 90 days)",
      },
    ],
  },
  {
    id: "support",
    label: "Support Center",
    icon: LifeBuoy,
    items: [
      {
        href: "/super-admin/tickets",
        label: "Report Bugs",
        icon: Bug,
        description: "Bug reports and tickets from every school and role",
        exact: true,
        // The one sidebar tab for the whole bug area: ticket details, the
        // Solved Archive, Ticket Settings and the Report a Bug form all light it up.
        matches: /^\/super-admin\/(tickets\/([a-f\d]{24}|archive|settings)|report-bug)$/i,
        badge: "ticketsUnread",
      },
      // Reached from the in-page tabs, the "New" menu and the profile menu,
      // not the sidebar. Listed for breadcrumbs and the command palette.
      { href: "/super-admin/tickets/archive", label: "Solved Archive", icon: Archive, description: "Past fixes, searchable", hidden: true },
      { href: "/super-admin/tickets/settings", label: "Ticket Settings", icon: Settings2, description: "Retention and upload limits", hidden: true },
      { href: "/super-admin/report-bug", label: "Report a Bug", icon: Bug, description: "File a ticket as System Administrator", hidden: true },
    ],
  },
  {
    // Creator & Influencer Partner Program (isolated module: components/partners, lib/partners).
    id: "partners",
    label: "Partner Management",
    icon: Handshake,
    items: [
      { href: "/super-admin/partners", label: "Dashboard", icon: LayoutDashboard, description: "Partner program overview and alerts", exact: true },
      { href: "/super-admin/partners/applications", label: "Applications", icon: ClipboardList, description: "Review creators who applied to partner" },
      { href: "/super-admin/partners/influencers", label: "Influencers", icon: UsersRound, description: "Approved partners, their schools and earnings" },
      { href: "/super-admin/partners/promo-codes", label: "Promo Codes", icon: TicketPercent, description: "Partner codes, discounts and commission" },
      { href: "/super-admin/partners/code-requests", label: "Code Requests", icon: TicketPlus, description: "Extra promo codes partners asked for" },
      { href: "/super-admin/partners/campaigns", label: "Campaigns", icon: Megaphone, description: "Campaigns, assigned codes and partners" },
      { href: "/super-admin/partners/analytics", label: "Analytics", icon: BarChart3, description: "Funnel, revenue and top performers" },
      { href: "/super-admin/partners/commissions", label: "Commissions", icon: Coins, description: "Approve and track partner commission" },
      { href: "/super-admin/partners/withdrawals", label: "Withdraw Requests", icon: Banknote, description: "Partner payout requests" },
      { href: "/super-admin/partners/settings", label: "Settings", icon: Settings2, description: "Partner program defaults and rules" },
      { href: "/super-admin/partners/registrations", label: "School Registrations", icon: Inbox, description: "School sign-ups from referral links", hidden: true },
    ],
  },
  {
    id: "platform",
    label: "Platform",
    icon: ShieldCheck,
    items: [
      { href: "/super-admin/admins", label: "Super Admins", icon: ShieldCheck, description: "Add or remove people who can run the platform" },
    ],
  },
];

export const SA_ALL_ITEMS: SaNavItem[] = [SA_HOME, ...SA_NAV_GROUPS.flatMap((g) => g.items)];

export function isNavItemActive(item: SaNavItem, pathname: string): boolean {
  if (item.matches?.test(pathname)) return true;
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export interface Crumb {
  label: string;
  href?: string;
}

/** "Super Admin › Support Center › Report Bugs › Details" */
export function breadcrumbsFor(pathname: string): Crumb[] {
  const crumbs: Crumb[] = [{ label: "Super Admin", href: SA_HOME.href }];
  if (pathname === SA_HOME.href) return [...crumbs, { label: SA_HOME.label }];

  for (const group of SA_NAV_GROUPS) {
    // Prefer the most specific (longest) matching item.
    const item = [...group.items].sort((a, b) => b.href.length - a.href.length).find((i) => isNavItemActive(i, pathname));
    if (!item) continue;
    crumbs.push({ label: group.label });
    const isDetail = pathname !== item.href;
    crumbs.push({ label: item.label, href: isDetail ? item.href : undefined });
    if (isDetail) crumbs.push({ label: "Details" });
    return crumbs;
  }
  return crumbs;
}

/** The page title for the current route (mobile header, document title). */
export function pageTitleFor(pathname: string): string {
  const crumbs = breadcrumbsFor(pathname);
  return crumbs[crumbs.length - 1]?.label ?? "Super Admin";
}
