"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, KeyRound, Loader2, LogOut, MailCheck, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { AuthShell } from "@/components/partners/portal/AuthShell";
import { clearPartnerSession, getPartnerToken, getPartnerUser, partnerRequest, setPartnerSession, type PartnerUser } from "@/lib/partners/portalClient";

// First sign-in after approval (or an admin password reset): the partner
// verifies the temporary password from their email and chooses their own.
// The server refuses every other portal request until this is done.
export default function PartnerSetPasswordPage() {
  const router = useRouter();
  const [user, setUser] = useState<PartnerUser | null>(null);
  const [temp, setTemp] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const stored = getPartnerUser();
    if (!getPartnerToken() || !stored) {
      router.replace("/partner/login");
      return;
    }
    if (!stored.mustChangePassword) {
      router.replace("/partner");
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the stored session on mount
    setUser(stored);
  }, [router]);

  const rules = [
    { ok: next.length >= 8, label: "At least 8 characters" },
    { ok: /[A-Za-z]/.test(next) && /\d/.test(next), label: "A letter and a number" },
    { ok: !!next && next !== temp, label: "Different from the temporary password" },
    { ok: !!next && next === confirm, label: "Both new passwords match" },
  ];
  const ready = !!temp && rules.every((r) => r.ok);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!temp) return setError("Enter the temporary password from your email.");
    if (!ready) return setError("Your new password doesn't meet all the rules below.");
    setSaving(true);
    setError("");
    try {
      const json = await partnerRequest<{ message: string; data: { token: string } }>("/partners/me/password", { method: "POST", body: { currentPassword: temp, newPassword: next } });
      if (user) setPartnerSession(json.data.token, { ...user, mustChangePassword: false });
      toast.success(json.message, { description: "We've emailed you a confirmation." });
      router.replace("/partner");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't set your password.");
      setSaving(false);
    }
  };

  const signOut = () => {
    clearPartnerSession();
    router.replace("/partner/login");
  };

  if (!user) return <div className="min-h-dvh bg-background" />;
  const type = show ? "text" : "password";

  return (
    <AuthShell>
      <div>
        <div className="flex items-center justify-between gap-3">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/[0.08] px-3 py-1 text-[12px] font-semibold text-primary ring-1 ring-primary/15">Partner Portal</p>
          <Button variant="ghost" size="sm" className="rounded-lg text-muted-foreground" onClick={signOut}>
            <LogOut /> Sign out
          </Button>
        </div>

        <h1 className="mt-4 font-heading text-[28px] leading-tight font-extrabold tracking-tight">Set your password</h1>
        <p className="text-[13.5px] text-muted-foreground">
          Welcome, {user.name.split(" ")[0]}! For your security, verify the temporary password we emailed to <b className="font-semibold text-foreground">{user.email}</b> and choose your own.
        </p>

        <ol className="mt-5 grid gap-2 sm:grid-cols-2">
          {[
            { icon: MailCheck, title: "1. Verify", text: "Enter the temporary password from your email." },
            { icon: KeyRound, title: "2. Choose", text: "Set a new password only you know." },
          ].map((s) => (
            <li key={s.title} className="flex gap-2.5 rounded-xl bg-primary/[0.05] p-3 ring-1 ring-primary/15">
              <s.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold">{s.title}</span>
                <span className="block text-[12px] leading-snug text-muted-foreground">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>

        <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="sp-temp">Temporary password <span className="font-normal text-muted-foreground">(from your email)</span></Label>
            <div className="relative">
              <Input id="sp-temp" type={type} value={temp} onChange={(e) => { setTemp(e.target.value.trim()); setError(""); }} autoComplete="current-password" autoFocus className="h-12 rounded-xl bg-card pr-12 font-mono text-[15px]" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground" aria-label={show ? "Hide passwords" : "Show passwords"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-new">New password</Label>
            <Input id="sp-new" type={type} value={next} onChange={(e) => { setNext(e.target.value); setError(""); }} autoComplete="new-password" className="h-12 rounded-xl bg-card text-[15px]" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-confirm">Confirm new password</Label>
            <Input id="sp-confirm" type={type} value={confirm} onChange={(e) => { setConfirm(e.target.value); setError(""); }} autoComplete="new-password" className="h-12 rounded-xl bg-card text-[15px]" />
          </div>

          <ul className="grid gap-1.5 rounded-xl bg-muted/50 p-3 sm:grid-cols-2" aria-label="Password rules">
            {rules.map((r) => (
              <li key={r.label} className={cn("flex items-center gap-2 text-[12px]", r.ok ? "text-success" : "text-muted-foreground")}>
                <span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-full", r.ok ? "bg-success text-white" : "ring-1 ring-border")}>
                  {r.ok && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                {r.label}
              </li>
            ))}
          </ul>

          {error && <p role="alert" className="rounded-xl bg-destructive/8 px-3.5 py-2.5 text-[13px] text-destructive ring-1 ring-destructive/30">{error}</p>}

          <Button type="submit" className={cn(PRIMARY_CTA, "h-12 w-full text-[15px]")} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Verify & set password
          </Button>
        </form>

        <p className="mt-5 text-center text-[12px] text-muted-foreground">Can&apos;t find the email? Check spam, or ask EduNivo support to resend your temporary password.</p>
      </div>
    </AuthShell>
  );
}
