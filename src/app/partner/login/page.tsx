"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPartnerToken, setPartnerSession } from "@/lib/partners/portalClient";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { AuthShell } from "@/components/partners/portal/AuthShell";
import { cn } from "@/lib/utils";

// Partner Portal sign-in (creators / influencers). Separate from the school
// login (/login) and the Super Admin login.
export default function PartnerLoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}

const field = "h-12 rounded-xl bg-card pl-11 text-[15px] shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

function LoginForm() {
  const router = useRouter();
  const expired = useSearchParams().get("expired") === "1";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(expired ? "Your session expired. Please sign in again." : "");

  useEffect(() => {
    if (getPartnerToken()) router.replace("/partner");
  }, [router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/partners/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || "Couldn't sign you in.");
      setPartnerSession(json.data.token, json.data.user);
      router.replace(json.data.user.mustChangePassword ? "/partner/set-password" : "/partner");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign you in.");
      setLoading(false);
    }
  };

  return (
    <div>
      <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/[0.08] px-3 py-1 text-[12px] font-semibold text-primary ring-1 ring-primary/15">Partner Portal</p>
      <h1 className="mt-4 font-heading text-[28px] leading-tight font-extrabold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-[14px] text-muted-foreground">Sign in to track your referrals and earnings.</p>

      <form onSubmit={submit} className="mt-7 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="pl-email" className="text-[13px]">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
            <Input id="pl-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" required className={field} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pl-password" className="text-[13px]">Password</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
            <Input id="pl-password" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="Your password" required className={cn(field, "pr-12")} />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
            </button>
          </div>
          <p className="text-[12px] text-muted-foreground">First time? Use the temporary password from your approval email.</p>
        </div>
        {error && <p role="alert" className="rounded-xl bg-destructive/[0.07] px-3.5 py-2.5 text-[13px] text-destructive ring-1 ring-destructive/25">{error}</p>}
        <Button type="submit" className={cn(PRIMARY_CTA, "h-12 w-full text-[15px]")} disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : null} Sign in {!loading && <ArrowRight />}
        </Button>
      </form>

      <div className="mt-7 rounded-2xl bg-muted/60 p-4 text-[13px] ring-1 ring-border/60">
        <p className="text-muted-foreground">
          Not a partner yet? <Link href="/become-a-partner" className="font-semibold text-primary hover:underline">Apply to the Partner Program</Link>
        </p>
        <p className="mt-1.5 text-[12px] text-muted-foreground">Forgot your password? Email EduNivo support and we&apos;ll send you a new one.</p>
      </div>
    </div>
  );
}
