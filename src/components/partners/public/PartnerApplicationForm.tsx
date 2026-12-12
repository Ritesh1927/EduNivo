"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Loader2, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { BTN_PRIMARY } from "@/components/marketing/styles";
import { AUDIENCE_TYPES, EXPERIENCE_LEVELS, PHONE_RE, PLATFORM_OPTIONS, PROMOTION_METHODS } from "@/lib/partners/options";
import { FormSection, PField, PSelect, PUBLIC_INPUT } from "./fields";
import { AUDIENCE_ICONS, EXPERIENCE_ICONS, PLATFORM_ICONS, PROMOTION_ICONS } from "./optionIcons";

// The "Become a Partner" application form: the basics the team needs to
// review an applicant, in three short sections. Payout details are
// collected in the Partner Portal after approval. Client checks mirror
// lib/partners/validation.ts; the server re-validates everything.

const EMPTY = {
  fullName: "", email: "", phone: "", country: "India", state: "", city: "",
  primaryPlatform: "", profileLink: "", followers: "", averageViews: "", audienceType: "", promotionMethod: "", experience: "", otherLink: "",
  about: "", agree: false, nickname: "",
};
type FormState = typeof EMPTY;
type Key = keyof FormState;

const LINK_PLACEHOLDER: Record<string, string> = {
  instagram: "instagram.com/yourhandle",
  youtube: "youtube.com/@yourchannel",
  facebook: "facebook.com/yourpage",
  linkedin: "linkedin.com/in/yourname",
  website: "https://yourblog.com",
  other: "Link to your profile",
};

function validate(f: FormState): Partial<Record<Key, string>> {
  const e: Partial<Record<Key, string>> = {};
  if (f.fullName.trim().length < 2) e.fullName = "Please enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter a valid email address.";
  if (!PHONE_RE.test(f.phone.trim())) e.phone = "Enter a valid phone number.";
  if (f.country.trim().length < 2) e.country = "Please enter your country.";
  if (f.state.trim().length < 2) e.state = "Please enter your state.";
  if (f.city.trim().length < 2) e.city = "Please enter your city.";
  if (!f.primaryPlatform) e.primaryPlatform = "Choose your main platform.";
  if (f.profileLink.trim().length < 3) e.profileLink = "Add a link to your profile or channel.";
  if (!/^\d+$/.test(f.followers)) e.followers = "Enter your follower count.";
  if (!/^\d+$/.test(f.averageViews)) e.averageViews = "Enter your average views (0 if new).";
  if (!f.audienceType) e.audienceType = "Choose who mostly follows you.";
  if (!f.promotionMethod) e.promotionMethod = "Choose how you'll promote EduNivo.";
  if (!f.experience) e.experience = "Choose your experience.";
  if (!f.agree) e.agree = "Please accept the partner terms.";
  return e;
}

export function PartnerApplicationForm({ open }: { open: boolean }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState("");
  const [done, setDone] = useState<{ applicationNo: string; statusToken: string } | null>(null);

  const set = <K extends Key>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const input = (k: Key, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      id={`pa-${k}`}
      value={String(form[k])}
      onChange={(e) => set(k, e.target.value as never)}
      aria-invalid={!!errors[k] || undefined}
      aria-describedby={errors[k] ? `pa-${k}-error` : undefined}
      className={PUBLIC_INPUT}
      {...props}
    />
  );
  const digits = (k: "followers" | "averageViews") => (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value.replace(/\D/g, "").slice(0, 10));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = validate(form);
    setErrors(next);
    setServerError("");
    const first = Object.keys(next)[0];
    if (first) {
      document.getElementById(`pa-${first}`)?.focus();
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/partners/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, followers: Number(form.followers), averageViews: Number(form.averageViews) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.message || "Couldn't submit your application. Please try again.");
      setDone(json.data);
      window.scrollTo({ top: document.getElementById("apply")?.offsetTop ?? 0, behavior: "smooth" });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Couldn't submit your application.");
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <div className="flex flex-col items-center py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-warning/15 text-warning"><Clock className="h-7 w-7" /></span>
        <h3 className="mt-4 font-heading text-[20px] font-bold">Applications are paused</h3>
        <p className="mt-2 max-w-sm text-[15px] text-muted-foreground">We&apos;re not taking new partners right now. Please check back soon.</p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col items-center py-10 text-center" role="status">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success/12 text-success ring-8 ring-success/[0.06]"><CheckCircle2 className="h-8 w-8" /></span>
        <h3 className="mt-5 font-heading text-[22px] font-bold">Application submitted!</h3>
        <p className="mt-2 max-w-md text-[15px] text-muted-foreground">Thanks, {form.fullName.split(" ")[0]}. Our team reviews every application, usually within 3 working days. We&apos;ve emailed you a confirmation.</p>
        <dl className="mt-6 grid w-full max-w-sm grid-cols-2 gap-3 text-left">
          <div className="rounded-xl bg-[#F8F8FE] p-3 ring-1 ring-foreground/[0.06]"><dt className="text-[12px] text-muted-foreground">Application</dt><dd className="font-heading font-bold">{done.applicationNo}</dd></div>
          <div className="rounded-xl bg-[#F8F8FE] p-3 ring-1 ring-foreground/[0.06]"><dt className="text-[12px] text-muted-foreground">Status</dt><dd className="flex items-center gap-1.5 font-heading font-bold text-warning"><Clock className="h-4 w-4" /> Pending</dd></div>
        </dl>
        {done.statusToken && (
          <Link href={`/become-a-partner/status?token=${done.statusToken}`} className={cn(BTN_PRIMARY, "mt-6")}>
            Track my application <ArrowRight className="h-4.5 w-4.5" />
          </Link>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-7">
      <FormSection step={1} title="About you">
        <div className="grid gap-4 sm:grid-cols-2">
          <PField id="pa-fullName" label="Full name" error={errors.fullName}>{input("fullName", { autoComplete: "name", maxLength: 80 })}</PField>
          <PField id="pa-email" label="Email" error={errors.email}>{input("email", { type: "email", autoComplete: "email", maxLength: 160 })}</PField>
          <PField id="pa-phone" label="Phone" error={errors.phone}>{input("phone", { type: "tel", autoComplete: "tel", inputMode: "tel", maxLength: 18 })}</PField>
          <PField id="pa-country" label="Country" error={errors.country}>{input("country", { autoComplete: "country-name", maxLength: 60 })}</PField>
          <PField id="pa-state" label="State" error={errors.state}>{input("state", { autoComplete: "address-level1", maxLength: 60 })}</PField>
          <PField id="pa-city" label="City" error={errors.city}>{input("city", { autoComplete: "address-level2", maxLength: 60 })}</PField>
        </div>
      </FormSection>

      <FormSection step={2} title="Your audience">
        <div className="grid gap-4 sm:grid-cols-2">
          <PField id="pa-primaryPlatform" label="Main platform" error={errors.primaryPlatform}>
            <PSelect id="pa-primaryPlatform" value={form.primaryPlatform} onChange={(v) => set("primaryPlatform", v)} options={PLATFORM_OPTIONS} icons={PLATFORM_ICONS} placeholder="Choose a platform" invalid={!!errors.primaryPlatform} />
          </PField>
          <PField id="pa-profileLink" label="Profile or channel link" error={errors.profileLink}>
            {input("profileLink", { placeholder: LINK_PLACEHOLDER[form.primaryPlatform] ?? "Link to your profile", maxLength: 200, autoComplete: "url" })}
          </PField>
          <PField id="pa-followers" label="Followers" error={errors.followers}>
            {input("followers", { inputMode: "numeric", placeholder: "e.g. 25000", onChange: digits("followers") })}
          </PField>
          <PField id="pa-averageViews" label="Average views per post / video" error={errors.averageViews}>
            {input("averageViews", { inputMode: "numeric", placeholder: "e.g. 3000", onChange: digits("averageViews") })}
          </PField>
          <PField id="pa-audienceType" label="Who mostly follows you?" error={errors.audienceType}>
            <PSelect id="pa-audienceType" value={form.audienceType} onChange={(v) => set("audienceType", v)} options={AUDIENCE_TYPES} icons={AUDIENCE_ICONS} placeholder="Choose an audience" invalid={!!errors.audienceType} />
          </PField>
          <PField id="pa-promotionMethod" label="How will you promote EduNivo?" error={errors.promotionMethod}>
            <PSelect id="pa-promotionMethod" value={form.promotionMethod} onChange={(v) => set("promotionMethod", v)} options={PROMOTION_METHODS} icons={PROMOTION_ICONS} placeholder="Choose a method" invalid={!!errors.promotionMethod} />
          </PField>
          <PField id="pa-experience" label="Creating content for" error={errors.experience}>
            <PSelect id="pa-experience" value={form.experience} onChange={(v) => set("experience", v)} options={EXPERIENCE_LEVELS} icons={EXPERIENCE_ICONS} placeholder="Choose experience" invalid={!!errors.experience} />
          </PField>
          <PField id="pa-otherLink" label="Another profile" optional>
            {input("otherLink", { placeholder: "e.g. your website or second channel", maxLength: 200, autoComplete: "url" })}
          </PField>
        </div>
      </FormSection>

      <FormSection step={3} title="Tell us more" description="Optional, but it helps our team review faster.">
        <PField id="pa-about" label="About your content" optional>
          <textarea
            id="pa-about"
            value={form.about}
            onChange={(e) => set("about", e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="What do you create, and why would your audience care about EduNivo?"
            className={cn(PUBLIC_INPUT, "h-auto resize-y py-3")}
          />
        </PField>
      </FormSection>

      <div className="space-y-2">
        <label className="flex items-start gap-3 text-[14px] text-foreground/80">
          <input type="checkbox" id="pa-agree" checked={form.agree} onChange={(e) => set("agree", e.target.checked)} aria-invalid={!!errors.agree || undefined} className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-[var(--primary)]" />
          <span>
            I&apos;ll promote EduNivo honestly and disclose that I&apos;m a partner. I accept the <Link href="/terms" className="font-semibold text-primary hover:underline">Terms & Conditions</Link>.
          </span>
        </label>
        {errors.agree && <p role="alert" className="text-[12.5px] text-destructive">{errors.agree}</p>}
      </div>

      {/* Honeypot: hidden from people, irresistible to bots. */}
      <input type="text" name="nickname" tabIndex={-1} autoComplete="off" value={form.nickname} onChange={(e) => set("nickname", e.target.value)} className="hidden" aria-hidden />
      {serverError && <p role="alert" className="rounded-xl bg-destructive/8 px-4 py-3 text-[14px] text-destructive ring-1 ring-destructive/50">{serverError}</p>}

      <div className="space-y-2">
        <button type="submit" disabled={sending} className={cn(BTN_PRIMARY, "w-full")}>
          {sending ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Send className="h-4.5 w-4.5" />}
          {sending ? "Submitting…" : "Submit application"}
        </button>
        <p className="text-center text-[12.5px] text-muted-foreground">Takes about 2 minutes. Payout details are added after you&apos;re approved.</p>
      </div>
    </form>
  );
}
