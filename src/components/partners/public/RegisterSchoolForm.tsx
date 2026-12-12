"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { BadgePercent, CheckCircle2, Loader2, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { BTN_PRIMARY } from "@/components/marketing/styles";
import { INDIAN_MOBILE_RE, STUDENT_RANGES } from "@/lib/partners/options";
import { PField, PSelect, PUBLIC_INPUT } from "./fields";
import { STUDENT_RANGE_ICONS } from "./optionIcons";

// "Register your school" form behind referral links (/register?ref=CODE).
// The referral is remembered three ways: the server sets a first-party
// cookie for the referral window, the tab keeps it in sessionStorage, and
// the click itself is stored in the database. Expired or disabled codes
// are simply ignored.

const SESSION_KEY = "edunivo_ref";
const EMPTY = { schoolName: "", contactName: "", email: "", phone: "", city: "", students: "", nickname: "" };

interface Referral {
  code: string;
  discountLabel: string;
  discountValue: number;
}

export function RegisterSchoolForm() {
  const params = useSearchParams();
  const refParam = (params.get("ref") || "").trim().toUpperCase().slice(0, 40);
  const [referral, setReferral] = useState<Referral | null>(null);
  const tracked = useRef(false);

  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    const save = (r: Referral | null) => {
      setReferral(r);
      try {
        if (r) sessionStorage.setItem(SESSION_KEY, r.code);
        else sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // Storage blocked (private mode): the cookie still carries the referral.
      }
    };
    const load = async () => {
      try {
        if (refParam) {
          // One click per code per browser tab session, however often the page is refreshed.
          const onceKey = `edunivo_ref_tracked:${refParam}`;
          let alreadyTracked = false;
          try {
            alreadyTracked = sessionStorage.getItem(onceKey) === "1";
          } catch {}
          const res = alreadyTracked
            ? await fetch("/api/partners/track")
            : await fetch("/api/partners/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: refParam }) });
          const json = await res.json().catch(() => ({}));
          try {
            sessionStorage.setItem(onceKey, "1");
          } catch {}
          save(json.data ?? null);
        } else {
          const json = await fetch("/api/partners/track").then((r) => r.json()).catch(() => ({}));
          save(json.data ?? null);
        }
      } catch {
        save(null);
      }
    };
    load();
  }, [refParam]);

  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof EMPTY, string>>>({});
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState("");
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof EMPTY, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (form.schoolName.trim().length < 2) next.schoolName = "Please enter your school name.";
    if (form.contactName.trim().length < 2) next.contactName = "Please enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (!INDIAN_MOBILE_RE.test(form.phone.trim())) next.phone = "Enter a valid 10-digit mobile number.";
    if (form.city.trim().length < 2) next.city = "Please enter your city.";
    if (!form.students) next.students = "Choose the number of students.";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length) return;
    setSending(true);
    try {
      const res = await fetch("/api/partners/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, ref: referral?.code ?? "" }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.message || "Couldn't send your registration.");
      try {
        sessionStorage.removeItem(SESSION_KEY);
      } catch {}
      setDone(true);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Couldn't send your registration.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="flex flex-col items-center py-10 text-center" role="status">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success/12 text-success ring-8 ring-success/[0.06]"><CheckCircle2 className="h-8 w-8" /></span>
        <h3 className="mt-5 font-heading text-[22px] font-bold">Registration received!</h3>
        <p className="mt-2 max-w-md text-[15px] text-muted-foreground">
          Thanks, {form.contactName.split(" ")[0]}. Our onboarding team will call you within one working day to set up {form.schoolName}
          {referral ? `, with your ${referral.discountLabel} partner discount applied` : ""}.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {referral && (
        <div className="flex items-center gap-3 rounded-xl bg-success/[0.08] px-4 py-3 ring-1 ring-success/25">
          <BadgePercent className="h-5 w-5 shrink-0 text-success" />
          <p className="text-[14px]">
            Partner code <b className="tracking-wide">{referral.code}</b> applied{referral.discountValue > 0 ? <> · <b>{referral.discountLabel} off</b> your subscription</> : ""}.
          </p>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <PField id="rs-schoolName" label="School name" error={errors.schoolName} className="sm:col-span-2">
          <input id="rs-schoolName" value={form.schoolName} onChange={(e) => set("schoolName", e.target.value)} maxLength={120} aria-invalid={!!errors.schoolName || undefined} className={PUBLIC_INPUT} />
        </PField>
        <PField id="rs-contactName" label="Your name" error={errors.contactName}>
          <input id="rs-contactName" value={form.contactName} onChange={(e) => set("contactName", e.target.value)} autoComplete="name" maxLength={80} aria-invalid={!!errors.contactName || undefined} className={PUBLIC_INPUT} />
        </PField>
        <PField id="rs-phone" label="Mobile number" error={errors.phone}>
          <input id="rs-phone" type="tel" inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" maxLength={16} aria-invalid={!!errors.phone || undefined} className={PUBLIC_INPUT} />
        </PField>
        <PField id="rs-email" label="Email" error={errors.email} hint="We'll use this as the school admin login.">
          <input id="rs-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" maxLength={160} aria-invalid={!!errors.email || undefined} className={PUBLIC_INPUT} />
        </PField>
        <PField id="rs-city" label="City" error={errors.city}>
          <input id="rs-city" value={form.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" maxLength={80} aria-invalid={!!errors.city || undefined} className={PUBLIC_INPUT} />
        </PField>
        <PField id="rs-students" label="Number of students" error={errors.students} className="sm:col-span-2">
          <PSelect id="rs-students" value={form.students} onChange={(v) => set("students", v)} options={STUDENT_RANGES} icons={STUDENT_RANGE_ICONS} placeholder="Choose a range" invalid={!!errors.students} />
        </PField>
      </div>
      <input type="text" name="nickname" tabIndex={-1} autoComplete="off" value={form.nickname} onChange={(e) => set("nickname", e.target.value)} className="hidden" aria-hidden />
      {serverError && <p role="alert" className="rounded-xl bg-destructive/8 px-4 py-3 text-[14px] text-destructive ring-1 ring-destructive/50">{serverError}</p>}
      <button type="submit" disabled={sending} className={cn(BTN_PRIMARY, "w-full")}>
        {sending ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Send className="h-4.5 w-4.5" />} {sending ? "Sending…" : "Register my school"}
      </button>
      <p className="text-center text-[12.5px] text-muted-foreground">Free onboarding and data import. No payment needed today.</p>
    </form>
  );
}
