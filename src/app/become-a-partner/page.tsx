import type { Metadata } from "next";
import Link from "next/link";
import "@/components/marketing/marketing.css";
import {
  ArrowRight, BadgePercent, BarChart3, ChevronDown, Gift, Headphones, IndianRupee, Link2, Megaphone, Repeat, ShieldCheck, Sparkles, UserCheck, Wallet,
} from "lucide-react";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { SiteFooter } from "@/components/marketing/CtaAndFooter";
import { Eyebrow, GradientIcon, GradientText, SectionHeading } from "@/components/marketing/ui";
import { BTN_PRIMARY, BTN_SECONDARY, CARD } from "@/components/marketing/styles";
import { Reveal } from "@/components/marketing/motion";
import { BRAND, type Tone } from "@/components/marketing/content";
import { PartnerApplicationForm } from "@/components/partners/public/PartnerApplicationForm";
import { getPartnerSettings } from "@/lib/partners/settings";

export const metadata: Metadata = {
  title: `Become a Partner · ${BRAND.name}`,
  description: `Creators and educators: earn commission by introducing schools to ${BRAND.name}. Apply to the ${BRAND.name} Partner Program.`,
};

// Applications can be opened or closed by Super Admins at any time.
export const revalidate = 0;

const BENEFITS: { title: string; text: string; icon: typeof Gift; tone: Tone }[] = [
  { title: "Recurring commission", text: "Earn on a school's first payment, and on every renewal for lifetime partners.", icon: Repeat, tone: "blue" },
  { title: "A discount for your audience", text: "Your promo code gives schools a real discount, so it's easy to recommend.", icon: BadgePercent, tone: "amber" },
  { title: "Live dashboard", text: "Track clicks, sign-ups, schools and earnings in your own Partner Portal.", icon: BarChart3, tone: "violet" },
  { title: "Fast UPI payouts", text: "Withdraw approved earnings to your UPI or bank account whenever you like.", icon: Wallet, tone: "green" },
  { title: "Ready-made content", text: "Product demos, talking points and creative support for your posts.", icon: Megaphone, tone: "rose" },
  { title: "Dedicated support", text: "A partner manager who helps your referred schools get started.", icon: Headphones, tone: "teal" },
];

const REQUIREMENTS = [
  "An active audience of teachers, school leaders, parents or education professionals",
  "At least one public channel: Instagram, YouTube, Facebook, LinkedIn or a blog",
  "Honest promotion, with clear disclosure that you're an EduNivo partner",
  "A UPI ID or bank account for payouts, added after you are approved",
];

const STEPS = [
  { title: "Apply", text: "Tell us about you and your audience. It takes 3 minutes.", icon: UserCheck },
  { title: "Get approved", text: "We review every application, usually within 3 working days.", icon: ShieldCheck },
  { title: "Share your link", text: "You get a promo code and a referral link for your content.", icon: Link2 },
  { title: "Earn", text: "When a school you referred pays, commission lands in your wallet.", icon: IndianRupee },
];

const FAQS = [
  { q: "Who can become a partner?", a: "Creators, educators, consultants and anyone with an audience of schools, teachers or parents. Approval depends on your audience fit, not just follower count." },
  { q: "How much can I earn?", a: "Your commission rate is confirmed when you're approved. It applies to each payment made by a school you referred, and for lifetime partners to every renewal too." },
  { q: "How are schools tracked to me?", a: "Through your referral link (remembered on the visitor's browser for a set number of days) or your promo code, which our team applies when the school registers." },
  { q: "When do I get paid?", a: "Commission is added when a referred school pays and becomes withdrawable once approved. Request a withdrawal from your Partner Portal and we pay it to your UPI or bank account." },
  { q: "Is there any cost to join?", a: "No. The Partner Program is free to join and free to stay in." },
];

export default async function BecomeAPartnerPage() {
  const { applicationsOpen } = await getPartnerSettings().catch(() => ({ applicationsOpen: true }));

  return (
    <div className="ms-landing min-h-screen bg-[#F8F8FE] font-sans text-foreground antialiased">
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden pt-28 pb-16 sm:pt-36 sm:pb-24">
          <div className="pointer-events-none absolute -top-24 right-[-10%] h-[420px] w-[420px] rounded-full bg-accent/15 blur-3xl" aria-hidden />
          <div className="relative mx-auto max-w-4xl px-5 text-center sm:px-8">
            <Eyebrow><Sparkles className="h-3.5 w-3.5" /> {BRAND.name} Partner Program</Eyebrow>
            <h1 className="mt-6 font-heading text-[34px] leading-[1.1] font-extrabold tracking-tight min-[380px]:text-[40px] sm:text-[56px]">
              Help schools go digital. <GradientText>Earn while you do it.</GradientText>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-[16px] leading-relaxed text-muted-foreground sm:text-[18px]">
              Join creators and educators who introduce schools to {BRAND.name}. Share your link, give schools a discount, and earn commission on every school that subscribes.
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <a href="#apply" className={BTN_PRIMARY}>Apply now <ArrowRight className="h-4.5 w-4.5" /></a>
              <Link href="/partner/login" className={BTN_SECONDARY}>Partner login</Link>
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <SectionHeading eyebrow="Why partner with us" title={<>Built for creators who <GradientText>care about education</GradientText></>} description="Everything you need to recommend EduNivo with confidence, and get rewarded for it." />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BENEFITS.map((b, i) => (
                <Reveal key={b.title} delay={(i % 3) * 80} className={`${CARD} h-full p-6`}>
                  <GradientIcon tone={b.tone}><b.icon className="h-5.5 w-5.5" /></GradientIcon>
                  <h3 className="mt-5 font-heading text-[17px] font-bold">{b.title}</h3>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">{b.text}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Requirements + how it works */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-2 lg:px-8">
            <Reveal>
              <SectionHeading align="left" eyebrow="Requirements" title={<>What we look for</>} />
              <ul className="mt-8 space-y-3">
                {REQUIREMENTS.map((r) => (
                  <li key={r} className={`${CARD} flex items-start gap-3 p-4 text-[15px]`}>
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" /> {r}
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={100}>
              <SectionHeading align="left" eyebrow="How it works" title={<>From application to <GradientText>first payout</GradientText></>} />
              <ol className="mt-8 space-y-4">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><s.icon className="h-5 w-5" /></span>
                    <span>
                      <span className="block font-heading text-[16px] font-bold">{i + 1}. {s.title}</span>
                      <span className="block text-[14.5px] text-muted-foreground">{s.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </Reveal>
          </div>
        </section>

        {/* Apply */}
        <section id="apply" className="scroll-mt-20 bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <SectionHeading eyebrow="Apply" title={<>Become an <GradientText>EduNivo partner</GradientText></>} description="Fill in your details below. We'll email you when your application is reviewed." />
            <div className={`${CARD} mt-10 p-5 sm:p-8`}>
              <PartnerApplicationForm open={applicationsOpen} />
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <SectionHeading eyebrow="FAQ" title={<>Questions, <GradientText>answered</GradientText></>} />
            <div className="mt-10 space-y-3">
              {FAQS.map((f) => (
                <details key={f.q} className={`${CARD} group p-5 [&_summary::-webkit-details-marker]:hidden`}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-[16px] font-bold">
                    {f.q}
                    <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
            <p className="mt-10 text-center text-[14px] text-muted-foreground">
              Already a partner? <Link href="/partner/login" className="font-semibold text-primary hover:underline">Sign in to the Partner Portal</Link> · Referring a school? <Link href="/register" className="font-semibold text-primary hover:underline">Register a school</Link>
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
