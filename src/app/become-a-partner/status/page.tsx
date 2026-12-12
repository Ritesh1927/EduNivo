"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import "@/components/marketing/marketing.css";
import { CheckCircle2, Clock, Loader2, MessageSquareMore, Send, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { SiteFooter } from "@/components/marketing/CtaAndFooter";
import { BTN_PRIMARY, CARD } from "@/components/marketing/styles";
import { PUBLIC_INPUT } from "@/components/partners/public/fields";

interface Status {
  applicationNo: string;
  name: string;
  status: "pending" | "info_requested" | "approved" | "rejected";
  submittedAt: string;
  updatedAt: string;
  rejectionReason: string;
  questions: { message: string; requestedAt: string; reply: string; repliedAt: string | null }[];
}

const STATUS_COPY = {
  pending: { label: "Pending review", text: "Our team is reviewing your application. We'll email you as soon as there's a decision.", icon: Clock, tone: "text-warning bg-warning/12" },
  info_requested: { label: "More information needed", text: "Our team has a question for you. Reply below and the review continues.", icon: MessageSquareMore, tone: "text-info bg-info/12" },
  approved: { label: "Approved", text: "Welcome aboard! Your login details were emailed to you.", icon: CheckCircle2, tone: "text-success bg-success/12" },
  rejected: { label: "Not approved", text: "We couldn't approve your application this time. You're welcome to apply again in the future.", icon: XCircle, tone: "text-destructive bg-destructive/10" },
} as const;

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function ApplicationStatusPage() {
  return (
    <div className="ms-landing min-h-screen bg-[#F8F8FE] font-sans text-foreground antialiased">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-5 pt-28 pb-20 sm:px-8 sm:pt-36">
        <Suspense fallback={<div className={`${CARD} h-64`} />}>
          <StatusView />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

function StatusView() {
  const token = useSearchParams().get("token") || "";
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ key: string; data: Status | null; error: string } | null>(null);
  const key = `${token}#${nonce}`;
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/partners/applications/status?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        setResult(res.ok && json.success ? { key, data: json.data, error: "" } : { key, data: null, error: json.message || "We couldn't find that application." });
      })
      .catch(() => !cancelled && setResult({ key, data: null, error: "Couldn't load your application. Check your connection." }));
    return () => {
      cancelled = true;
    };
  }, [token, key]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (reply.trim().length < 2) return setSendError("Please write a reply.");
    setSending(true);
    setSendError("");
    try {
      const res = await fetch("/api/partners/applications/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, reply }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || "Couldn't send your reply.");
      setReply("");
      setNonce((n) => n + 1);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Couldn't send your reply.");
    } finally {
      setSending(false);
    }
  };

  if (!result || result.key !== key) return <div className={`${CARD} flex h-64 items-center justify-center`}><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (!result.data) {
    return (
      <div className={`${CARD} p-8 text-center`}>
        <h1 className="font-heading text-[22px] font-bold">Application not found</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">{result.error}</p>
        <Link href="/become-a-partner" className={cn(BTN_PRIMARY, "mt-6")}>Go to the Partner Program</Link>
      </div>
    );
  }

  const a = result.data;
  const s = STATUS_COPY[a.status];
  const openQuestion = a.status === "info_requested" ? a.questions[a.questions.length - 1] : null;

  return (
    <div className="space-y-5">
      <div className={`${CARD} p-6 sm:p-8`}>
        <p className="text-[13px] font-semibold text-muted-foreground">Application {a.applicationNo}</p>
        <h1 className="mt-1 font-heading text-[24px] font-bold">Hi {a.name.split(" ")[0]}</h1>
        <div className="mt-5 flex items-start gap-3">
          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", s.tone)}><s.icon className="h-5 w-5" /></span>
          <div>
            <p className="font-heading text-[17px] font-bold">{s.label}</p>
            <p className="text-[14.5px] text-muted-foreground">{s.text}</p>
            {a.status === "rejected" && a.rejectionReason && <p className="mt-2 text-[14px]"><b>Note from our team:</b> {a.rejectionReason}</p>}
          </div>
        </div>
        <p className="mt-5 text-[12.5px] text-muted-foreground">Submitted {fmt(a.submittedAt)} · last updated {fmt(a.updatedAt)}</p>
        {a.status === "approved" && <Link href="/partner/login" className={cn(BTN_PRIMARY, "mt-6")}>Sign in to the Partner Portal</Link>}
      </div>

      {a.questions.length > 0 && (
        <div className={`${CARD} space-y-4 p-6 sm:p-8`}>
          <h2 className="font-heading text-[17px] font-bold">Messages</h2>
          {a.questions.map((q, i) => (
            <div key={i} className="space-y-2">
              <div className="rounded-xl bg-[#F8F8FE] p-4 ring-1 ring-foreground/[0.06]">
                <p className="text-[12px] text-muted-foreground">EduNivo team · {fmt(q.requestedAt)}</p>
                <p className="mt-1 text-[14.5px] whitespace-pre-wrap">{q.message}</p>
              </div>
              {q.reply && (
                <div className="ml-6 rounded-xl bg-primary/[0.06] p-4">
                  <p className="text-[12px] text-muted-foreground">You · {fmt(q.repliedAt)}</p>
                  <p className="mt-1 text-[14.5px] whitespace-pre-wrap">{q.reply}</p>
                </div>
              )}
            </div>
          ))}
          {openQuestion && !openQuestion.reply && (
            <form onSubmit={submit} className="space-y-3">
              <label htmlFor="reply" className="text-[13px] font-semibold text-foreground/80">Your reply</label>
              <textarea id="reply" value={reply} onChange={(e) => setReply(e.target.value)} rows={4} maxLength={2000} className={cn(PUBLIC_INPUT, "h-auto py-3")} />
              {sendError && <p role="alert" className="text-[13px] text-destructive">{sendError}</p>}
              <button type="submit" disabled={sending} className={cn(BTN_PRIMARY, "w-full sm:w-auto")}>
                {sending ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Send className="h-4.5 w-4.5" />} Send reply
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
