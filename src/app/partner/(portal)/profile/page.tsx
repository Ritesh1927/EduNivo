"use client";

import { Suspense, useState, type FormEvent } from "react";
import { BadgeCheck, KeyRound, Landmark, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/superAdminApi";
import { getPartnerUser, partnerRequest, setPartnerSession, updatePartnerUser } from "@/lib/partners/portalClient";
import { GST_RE, IFSC_RE, PAN_RE, PHONE_RE, UPI_RE } from "@/lib/partners/options";
import { ErrorBlock, PRIMARY_CTA } from "@/components/super-admin/ui";
import { cn } from "@/lib/utils";
import { initialsOf, PageHeading, PORTAL_CARD, PortalPanel, SurfaceTexture, WALLET_SURFACE } from "@/components/partners/portal/ui";
import { PLATFORM_LABELS, useSaData } from "@/components/partners/admin/kit";
import { FormField } from "@/components/partners/admin/forms";
import type { PortalMe } from "@/components/partners/portal/types";

const PAYOUT_KEYS = ["upi", "bankAccountName", "bankName", "bankAccountNumber", "bankIfsc", "pan", "gst"] as const;
type PayoutKey = (typeof PAYOUT_KEYS)[number];

// Partner Portal > Profile: contact + payout details (editable) and password.
// Commission, codes and account status are managed by EduNivo only.
export default function PartnerProfilePage() {
  return (
    <Suspense fallback={null}>
      <ProfileView />
    </Suspense>
  );
}

function ProfileView() {
  const { data, error, reload } = useSaData<PortalMe>("/partners/me", partnerRequest);
  const [phone, setPhone] = useState("");
  const [payout, setPayout] = useState<Record<PayoutKey, string>>(() => Object.fromEntries(PAYOUT_KEYS.map((k) => [k, ""])) as Record<PayoutKey, string>);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [prev, setPrev] = useState<PortalMe | null>(null);
  if (data && data !== prev) {
    setPrev(data);
    setPhone(data.profile.phone);
    setPayout(Object.fromEntries(PAYOUT_KEYS.map((k) => [k, data.profile.payout[k] ?? ""])) as Record<PayoutKey, string>);
  }

  const setP = (k: PayoutKey, v: string) => {
    setPayout((p) => ({ ...p, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!PHONE_RE.test(phone.trim())) next.phone = "Enter a valid phone number.";
    if (payout.upi && !UPI_RE.test(payout.upi)) next.upi = "Enter a valid UPI ID.";
    if (payout.bankIfsc && !IFSC_RE.test(payout.bankIfsc)) next.bankIfsc = "Enter a valid IFSC code.";
    if (payout.bankAccountNumber && !/^\d{6,20}$/.test(payout.bankAccountNumber)) next.bankAccountNumber = "6–20 digits.";
    if (!payout.bankAccountNumber !== !payout.bankIfsc) next.bankIfsc = "Enter both account number and IFSC, or neither.";
    if (payout.pan && !PAN_RE.test(payout.pan)) next.pan = "Enter a valid PAN.";
    if (payout.gst && !GST_RE.test(payout.gst)) next.gst = "Enter a valid GSTIN.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const json = await partnerRequest("/partners/me", { method: "PATCH", body: { phone, payout } });
      toast.success(json.message);
      reload();
    } catch (err) {
      toast.error("Couldn't save", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  if (error && !data) return <div className={PORTAL_CARD}><ErrorBlock message={error} onRetry={reload} /></div>;
  if (!data) return <div className="grid gap-6 lg:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>;
  const p = data.profile;
  const payoutReady = !!(p.payout.upi || p.payout.bankAccountNumber);

  return (
    <div className="space-y-6">
      <PageHeading title="Profile" description="Keep your payout details current so withdrawals reach you." />

      {/* Identity card */}
      <section className={cn(WALLET_SURFACE, "p-6 sm:p-7")}>
        <SurfaceTexture />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-white/15 font-heading text-[28px] font-extrabold ring-1 ring-white/25 backdrop-blur">{initialsOf(p.name)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-[24px] font-extrabold tracking-tight">{p.name}</h2>
            <p className="truncate text-[14px] text-white/75">{p.email}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
              {[
                PLATFORM_LABELS[String(p.primaryPlatform)],
                [p.city, p.state].filter(Boolean).join(", "),
                `Partner since ${formatDate(p.joinedAt)}`,
              ].filter(Boolean).map((t) => (
                <span key={t} className="rounded-full bg-white/12 px-3 py-1 ring-1 ring-white/20">{t}</span>
              ))}
            </div>
          </div>
          <span className={cn("inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1 sm:self-center", payoutReady ? "bg-emerald-400/20 text-emerald-200 ring-emerald-300/30" : "bg-amber-400/20 text-amber-100 ring-amber-300/30")}>
            {payoutReady ? <BadgeCheck className="h-3.5 w-3.5" /> : <Landmark className="h-3.5 w-3.5" />} {payoutReady ? "Payout details added" : "Payout details needed"}
          </span>
        </div>
        <p className="relative mt-5 text-[12px] text-white/55">To change your name, email or social profiles, contact EduNivo support.</p>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-start">
      <PortalPanel title="Contact & payout" description="Where your commission is paid." icon={Landmark}>
        <form onSubmit={save} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" error={errors.phone} htmlFor="pf-phone"><Input id="pf-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11 rounded-xl" /></FormField>
            <FormField label="UPI ID" error={errors.upi} htmlFor="pf-upi"><Input id="pf-upi" value={payout.upi} onChange={(e) => setP("upi", e.target.value.trim())} placeholder="name@okaxis" className="h-11 rounded-xl" /></FormField>
            <FormField label="Account holder name" htmlFor="pf-acname"><Input id="pf-acname" value={payout.bankAccountName} onChange={(e) => setP("bankAccountName", e.target.value)} className="h-11 rounded-xl" /></FormField>
            <FormField label="Bank name" htmlFor="pf-bank"><Input id="pf-bank" value={payout.bankName} onChange={(e) => setP("bankName", e.target.value)} className="h-11 rounded-xl" /></FormField>
            <FormField label="Account number" error={errors.bankAccountNumber} htmlFor="pf-acno"><Input id="pf-acno" inputMode="numeric" value={payout.bankAccountNumber} onChange={(e) => setP("bankAccountNumber", e.target.value.replace(/\D/g, "").slice(0, 20))} className="h-11 rounded-xl" /></FormField>
            <FormField label="IFSC" error={errors.bankIfsc} htmlFor="pf-ifsc"><Input id="pf-ifsc" value={payout.bankIfsc} onChange={(e) => setP("bankIfsc", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11))} className="h-11 rounded-xl" /></FormField>
            <FormField label="PAN (optional)" error={errors.pan} htmlFor="pf-pan"><Input id="pf-pan" value={payout.pan} onChange={(e) => setP("pan", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} className="h-11 rounded-xl" /></FormField>
            <FormField label="GSTIN (optional)" error={errors.gst} htmlFor="pf-gst"><Input id="pf-gst" value={payout.gst} onChange={(e) => setP("gst", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15))} className="h-11 rounded-xl" /></FormField>
          </div>
          <div className="flex justify-end">
            <Button type="submit" className={PRIMARY_CTA} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />} Save details</Button>
          </div>
        </form>
      </PortalPanel>
      <PasswordPanel />
      </div>
    </div>
  );
}

function PasswordPanel() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return setError("Use at least 8 characters.");
    if (next !== confirm) return setError("The new passwords don't match.");
    setSaving(true);
    setError("");
    try {
      const json = await partnerRequest<{ message: string; data: { token: string } }>("/partners/me/password", { method: "POST", body: { currentPassword: current, newPassword: next } });
      const user = getPartnerUser();
      if (user) setPartnerSession(json.data.token, { ...user, mustChangePassword: false });
      else updatePartnerUser({ mustChangePassword: false });
      setCurrent("");
      setNext("");
      setConfirm("");
      toast.success(json.message, { description: "Other devices were signed out." });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change your password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalPanel title="Change password" description="Signs you out on other devices." icon={KeyRound}>
      <form onSubmit={submit} className="space-y-3">
        <FormField label="Current password" htmlFor="pw-current"><Input id="pw-current" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" className="h-11 rounded-xl" /></FormField>
        <FormField label="New password" hint="At least 8 characters, with a letter and a number." htmlFor="pw-new"><Input id="pw-new" type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" className="h-11 rounded-xl" /></FormField>
        <FormField label="Confirm new password" htmlFor="pw-confirm"><Input id="pw-confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" className="h-11 rounded-xl" /></FormField>
        {error && <p role="alert" className="text-[13px] text-destructive">{error}</p>}
        <div className="flex justify-end">
          <Button type="submit" className={PRIMARY_CTA} disabled={saving || !current || !next}>{saving && <Loader2 className="animate-spin" />} Update password</Button>
        </div>
      </form>
    </PortalPanel>
  );
}
