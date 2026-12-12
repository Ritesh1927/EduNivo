import type { ReactNode } from "react";
import {
  Award, BookOpen, Building, Building2, Clapperboard, Crown, Globe, GraduationCap, Handshake, House, Images, Laptop, Link2, Mail, MonitorPlay, PenLine,
  Presentation, School, Sprout, TrendingUp, Users, UsersRound,
} from "lucide-react";

// Icons shown in front of the public partner-form dropdown options.
// Brand marks are simplified inline SVGs (lucide v1 ships no brand logos).

const svg = (children: ReactNode, label: string) => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" role="img" aria-label={label}>
    {children}
  </svg>
);

export const PLATFORM_ICONS: Record<string, ReactNode> = {
  instagram: svg(
    <>
      <defs>
        <linearGradient id="ig-grad" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#feda75" />
          <stop offset=".35" stopColor="#fa7e1e" />
          <stop offset=".65" stopColor="#d62976" />
          <stop offset="1" stopColor="#4f5bd5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig-grad)" />
      <circle cx="12" cy="12" r="4.3" fill="none" stroke="#fff" strokeWidth="2" />
      <circle cx="17.3" cy="6.7" r="1.3" fill="#fff" />
    </>,
    "Instagram",
  ),
  youtube: svg(
    <>
      <rect x="1.5" y="5" width="21" height="14" rx="4.5" fill="#ff0033" />
      <path d="M10 8.8v6.4l5.6-3.2z" fill="#fff" />
    </>,
    "YouTube",
  ),
  facebook: svg(
    <>
      <circle cx="12" cy="12" r="10.5" fill="#1877f2" />
      <path d="M13.3 21.4v-6.9h2.3l.4-2.7h-2.7v-1.7c0-.8.4-1.5 1.5-1.5H16V6.3a15 15 0 0 0-2.1-.2c-2.2 0-3.6 1.3-3.6 3.7v2h-2.4v2.7h2.4v6.9z" fill="#fff" />
    </>,
    "Facebook",
  ),
  linkedin: svg(
    <>
      <rect x="2" y="2" width="20" height="20" rx="4" fill="#0a66c2" />
      <circle cx="7.4" cy="7.4" r="1.6" fill="#fff" />
      <rect x="5.9" y="10" width="3" height="8" rx=".4" fill="#fff" />
      <path d="M11 10h2.8v1.1c.5-.8 1.5-1.3 2.7-1.3 2.1 0 3.2 1.3 3.2 3.7V18h-3v-4c0-1.1-.4-1.7-1.3-1.7s-1.4.6-1.4 1.7v4h-3z" fill="#fff" />
    </>,
    "LinkedIn",
  ),
  website: <Globe className="h-[18px] w-[18px] shrink-0" style={{ color: "var(--primary)" }} />,
  other: <Link2 className="h-[18px] w-[18px] shrink-0" style={{ color: "var(--muted-foreground)" }} />,
};

// Inline colour so it survives the select item's hover rule that recolours all descendants.
const tone = "h-[18px] w-[18px] shrink-0";
const iconStyle = { color: "var(--primary)" };

export const AUDIENCE_ICONS: Record<string, ReactNode> = {
  "School owners & principals": <School className={tone} style={iconStyle} />,
  "Teachers & educators": <GraduationCap className={tone} style={iconStyle} />,
  Parents: <Users className={tone} style={iconStyle} />,
  Students: <BookOpen className={tone} style={iconStyle} />,
  "EdTech professionals": <Laptop className={tone} style={iconStyle} />,
  "General audience": <UsersRound className={tone} style={iconStyle} />,
};

export const PROMOTION_ICONS: Record<string, ReactNode> = {
  "Short videos / Reels": <Clapperboard className={tone} style={iconStyle} />,
  "Long-form videos": <MonitorPlay className={tone} style={iconStyle} />,
  "Posts & stories": <Images className={tone} style={iconStyle} />,
  "Blog / website": <PenLine className={tone} style={iconStyle} />,
  "Newsletter / email": <Mail className={tone} style={iconStyle} />,
  "Webinars / events": <Presentation className={tone} style={iconStyle} />,
  "Direct school network": <Handshake className={tone} style={iconStyle} />,
};

export const EXPERIENCE_ICONS: Record<string, ReactNode> = {
  "Less than 1 year": <Sprout className={tone} style={iconStyle} />,
  "1–3 years": <TrendingUp className={tone} style={iconStyle} />,
  "3–5 years": <Award className={tone} style={iconStyle} />,
  "5+ years": <Crown className={tone} style={iconStyle} />,
};

export const STUDENT_RANGE_ICONS: Record<string, ReactNode> = {
  "Under 300": <House className={tone} style={iconStyle} />,
  "300 – 1,000": <Building className={tone} style={iconStyle} />,
  "1,000 – 3,000": <Building2 className={tone} style={iconStyle} />,
  "3,000+": <School className={tone} style={iconStyle} />,
};
