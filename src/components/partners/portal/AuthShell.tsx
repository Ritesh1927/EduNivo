import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { BadgeIndianRupee, GraduationCap, LineChart, Link2, ShieldCheck, Wallet } from "lucide-react";
import heroImage from "@/assets/login-img.png";

// Split-screen frame for the Partner Portal's sign-in and set-password
// screens: brand story + artwork on the left, the form on the right.

const POINTS = [
  { icon: Link2, text: "Your own referral link and promo code" },
  { icon: LineChart, text: "Live clicks, sign-ups and schools" },
  { icon: Wallet, text: "Commission straight to your UPI or bank" },
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-[#f6f6fd] lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden bg-[#0b0a1f] text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_20%_0%,rgba(80,72,229,0.55),transparent_60%),radial-gradient(70%_60%_at_100%_100%,rgba(141,97,245,0.45),transparent_60%)]" aria-hidden />
        <div className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(rgba(255,255,255,0.7)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]" aria-hidden />

        <div className="relative flex items-center gap-3 px-12 pt-10">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
            <GraduationCap className="h-5.5 w-5.5" />
          </span>
          <div>
            <p className="font-heading text-[17px] font-bold">EduNivo</p>
            <p className="text-[12px] text-white/60">Partner Program</p>
          </div>
        </div>

        <div className="relative px-12 pt-12">
          <h2 className="max-w-md font-heading text-[38px] leading-[1.08] font-extrabold tracking-tight">
            Earn with every school you bring to <span className="bg-gradient-to-r from-[#a5b4fc] to-[#d8b4fe] bg-clip-text text-transparent">EduNivo</span>
          </h2>
          <ul className="mt-7 space-y-3">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 text-[14.5px] text-white/85">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  <p.icon className="h-4 w-4" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mt-auto px-8 pb-8">
          <div className="relative">
            <Image src={heroImage} alt="" priority placeholder="blur" sizes="50vw" className="h-auto w-full rounded-3xl [mask-image:radial-gradient(85%_85%_at_50%_50%,black_60%,transparent)]" />
            {/* Floating proof chip */}
            <div className="absolute top-[14%] left-[4%] flex items-center gap-2.5 rounded-2xl bg-white/12 px-3.5 py-2.5 ring-1 ring-white/20 backdrop-blur-md">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300"><BadgeIndianRupee className="h-4.5 w-4.5" /></span>
              <span className="leading-tight">
                <span className="block text-[11px] text-white/65">Commission credited</span>
                <span className="block font-heading text-[14px] font-bold">₹2,160 · just now</span>
              </span>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-2 text-[12px] text-white/55"><ShieldCheck className="h-3.5 w-3.5" /> Secure partner sign-in · separate from school accounts</p>
        </div>
      </aside>

      {/* Form side */}
      <main className="flex min-h-dvh w-full flex-col">
        {/* Compact brand band (phones / tablets) */}
        <div className="relative overflow-hidden bg-[#0b0a1f] px-5 pt-6 pb-16 text-white lg:hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_90%_at_10%_0%,rgba(80,72,229,0.6),transparent_60%),radial-gradient(60%_80%_at_100%_100%,rgba(141,97,245,0.5),transparent_60%)]" aria-hidden />
          <div className="relative flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><GraduationCap className="h-5 w-5" /></span>
            <span className="font-heading text-[16px] font-bold">EduNivo <span className="font-medium text-white/60">Partner Program</span></span>
          </div>
          <p className="relative mt-4 max-w-xs font-heading text-[22px] leading-tight font-extrabold">Earn with every school you bring</p>
        </div>
        <div className="relative z-10 -mt-10 flex flex-1 items-start justify-center px-4 pb-10 lg:mt-0 lg:items-center lg:px-10 lg:py-10">
          <div className="w-full max-w-[440px] rounded-3xl bg-card p-6 shadow-[0_24px_60px_-30px_rgba(55,48,163,0.45)] ring-1 ring-border/70 sm:p-8 lg:bg-transparent lg:p-0 lg:shadow-none lg:ring-0">
            {children}
          </div>
        </div>
        <p className="pb-6 text-center text-[12px] text-muted-foreground">
          © EduNivo · <Link href="/terms" className="hover:text-foreground">Terms</Link> · <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
        </p>
      </main>
    </div>
  );
}
