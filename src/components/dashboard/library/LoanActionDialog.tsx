"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { BookX, CalendarPlus, IndianRupee, Loader2, RotateCcw, ScanBarcode, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Field } from "./IssueDialog";
import {
  libApi, fmtINR, fmtDate, dateInputValue, BORROWER_LABEL, LoanStatusPill,
  type LibraryCaps, type LibrarySettings, type Loan, type BookRow,
} from "./shared";

export type LoanAction = "return" | "renew" | "lost" | "settleFine";

const TITLES: Record<LoanAction, { title: string; icon: typeof Undo2; cta: string }> = {
  return: { title: "Return a book", icon: Undo2, cta: "Confirm return" },
  renew: { title: "Renew loan", icon: CalendarPlus, cta: "Renew" },
  lost: { title: "Mark book as lost", icon: BookX, cta: "Mark lost" },
  settleFine: { title: "Settle fine", icon: IndianRupee, cta: "Save" },
};

type FineChoice = "collect" | "waive" | "later";

// Mount only while open ({open && <LoanActionDialog … />}) so each use starts
// clean. `loan` may be omitted for "return" -- the librarian then scans or
// types the copy's accession number to find the open loan.
export function LoanActionDialog({
  action,
  loan: presetLoan,
  caps,
  settings,
  onClose,
  onDone,
}: {
  action: LoanAction;
  loan?: Loan | null;
  caps: LibraryCaps;
  settings: LibrarySettings;
  onClose: () => void;
  onDone: (loan: Loan) => void;
}) {
  const [loan, setLoan] = useState<Loan | null>(presetLoan || null);
  const [accession, setAccession] = useState("");
  const [finding, setFinding] = useState(false);
  const [condition, setCondition] = useState<"good" | "damaged">("good");
  const [fineChoice, setFineChoice] = useState<FineChoice>(caps.fines ? "collect" : "later");
  const [settleMode, setSettleMode] = useState<"paid" | "waived">("paid");
  const [renewDue, setRenewDue] = useState(dateInputValue(settings.loanDays));
  const [charge, setCharge] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Suggest the book's price as the replacement charge for a lost copy.
  useEffect(() => {
    if (action !== "lost" || !loan) return;
    let cancelled = false;
    libApi<{ data: { book: BookRow } }>(`/books/${loan.book}`)
      .then((res) => !cancelled && setCharge((prev) => (prev === "" ? String(res.data.book.price || 0) : prev)))
      .catch(() => !cancelled && setCharge((prev) => (prev === "" ? "0" : prev)));
    return () => {
      cancelled = true;
    };
  }, [action, loan]);

  const find = async () => {
    const acc = accession.trim();
    if (!acc) return;
    setFinding(true);
    try {
      const res = await libApi<{ data: { loans: Loan[] } }>(`/loans?status=active&accessionNo=${encodeURIComponent(acc)}`);
      if (res.data.loans.length === 0) toast.error(`No book with accession no. ${acc.toUpperCase()} is out on loan.`);
      else setLoan(res.data.loans[0]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setFinding(false);
    }
  };

  const lostCharge = Math.max(0, Number(charge) || 0);
  // What will be owed once this action is applied.
  const owedAfter = !loan
    ? 0
    : action === "renew"
      ? loan.amountDue
      : action === "lost"
        ? loan.amountDue + lostCharge
        : action === "return"
          ? loan.amountDue
          : loan.fineOutstanding;

  const submit = async () => {
    if (!loan) return;
    setSaving(true);
    try {
      const body =
        action === "return"
          ? { action, condition, fineAction: owedAfter > 0 ? fineChoice : "later", note }
          : action === "renew"
            ? { action, dueDate: renewDue }
            : action === "lost"
              ? { action, charge: lostCharge, fineAction: owedAfter > 0 ? fineChoice : "later", note }
              : { action, mode: settleMode, note };
      const res = await libApi<{ data: Loan }>(`/loans/${loan._id}`, { method: "PATCH", body });
      toast.success(
        action === "return" ? `"${loan.bookTitle}" returned.` : action === "renew" ? `Renewed until ${fmtDate(res.data.dueDate)}.` : action === "lost" ? "Marked as lost." : "Fine settled.",
      );
      onDone(res.data);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const meta = TITLES[action];
  const renewBlocked = action === "renew" && loan && loan.renewCount >= settings.maxRenewals;

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg"><meta.icon className="h-5 w-5 text-primary" /> {meta.title}</DialogTitle>
          {action === "return" && !loan && <DialogDescription>Scan the book&apos;s barcode or type its accession number.</DialogDescription>}
        </DialogHeader>

        {!loan ? (
          <div className="flex gap-2">
            <div className="relative flex-1">
              <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={accession}
                onChange={(e) => setAccession(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); find(); } }}
                placeholder="Accession no."
                className="pl-9 font-mono"
              />
            </div>
            <Button onClick={find} disabled={finding || !accession.trim()} className="gap-1.5">
              {finding ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Find
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/40 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{loan.bookTitle}</p>
                  <p className="text-xs text-muted-foreground">Accession no. <span className="font-mono font-semibold text-foreground">{loan.accessionNo}</span></p>
                </div>
                <LoanStatusPill loan={loan} />
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <span className="text-muted-foreground">Borrower</span>
                <span className="text-right font-medium text-foreground">{loan.borrowerName} <span className="text-muted-foreground">({BORROWER_LABEL[loan.borrowerType]})</span></span>
                <span className="text-muted-foreground">Issued</span>
                <span className="text-right text-foreground">{fmtDate(loan.issuedAt)}</span>
                <span className="text-muted-foreground">Due</span>
                <span className="text-right text-foreground">{fmtDate(loan.dueDate)}</span>
                {loan.renewCount > 0 && (
                  <>
                    <span className="text-muted-foreground">Renewed</span>
                    <span className="text-right text-foreground">{loan.renewCount} of {settings.maxRenewals}</span>
                  </>
                )}
                {loan.accruingFine > 0 && (
                  <>
                    <span className="text-muted-foreground">Late fine so far</span>
                    <span className="text-right font-semibold text-destructive">{fmtINR(loan.accruingFine)} ({loan.overdueDays} day{loan.overdueDays === 1 ? "" : "s"} × {fmtINR(settings.finePerDay)})</span>
                  </>
                )}
                {loan.fineOutstanding > 0 && (
                  <>
                    <span className="text-muted-foreground">Unpaid fine</span>
                    <span className="text-right font-semibold text-destructive">{fmtINR(loan.fineOutstanding)}</span>
                  </>
                )}
              </div>
            </div>

            {action === "return" && (
              <Field label="Condition on return">
                <div className="flex gap-2">
                  {(["good", "damaged"] as const).map((c) => (
                    <ChoiceChip key={c} active={condition === c} onClick={() => setCondition(c)}>
                      {c === "good" ? "Good" : "Damaged (keep off the shelf)"}
                    </ChoiceChip>
                  ))}
                </div>
              </Field>
            )}

            {action === "renew" && (
              renewBlocked ? (
                <p className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-warning">
                  {settings.maxRenewals === 0 ? "Renewals are turned off in Rules." : `Already renewed ${loan.renewCount} times — the limit is ${settings.maxRenewals}. Return the book instead.`}
                </p>
              ) : (
                <>
                  <Field label="New due date">
                    <Input type="date" value={renewDue} min={dateInputValue(0)} onChange={(e) => setRenewDue(e.target.value)} />
                  </Field>
                  {loan.accruingFine > 0 && (
                    <p className="text-xs text-muted-foreground">The {fmtINR(loan.accruingFine)} late fine so far is recorded now and stays owed after renewing.</p>
                  )}
                </>
              )
            )}

            {action === "lost" && (
              <Field label="Replacement charge (₹) — defaults to the book's price">
                <Input type="number" min={0} value={charge} onChange={(e) => setCharge(e.target.value)} />
              </Field>
            )}

            {action === "settleFine" && (
              <Field label={`Outstanding: ${fmtINR(loan.fineOutstanding)}`}>
                <div className="flex gap-2">
                  <ChoiceChip active={settleMode === "paid"} onClick={() => setSettleMode("paid")}>Collected</ChoiceChip>
                  <ChoiceChip active={settleMode === "waived"} onClick={() => setSettleMode("waived")}>Waive</ChoiceChip>
                </div>
              </Field>
            )}

            {(action === "return" || action === "lost") && owedAfter > 0 && (
              caps.fines ? (
                <Field label={`Amount owed: ${fmtINR(owedAfter)}`}>
                  <div className="flex flex-wrap gap-2">
                    <ChoiceChip active={fineChoice === "collect"} onClick={() => setFineChoice("collect")}>Collected now</ChoiceChip>
                    <ChoiceChip active={fineChoice === "waive"} onClick={() => setFineChoice("waive")}>Waive</ChoiceChip>
                    <ChoiceChip active={fineChoice === "later"} onClick={() => setFineChoice("later")}>Leave pending</ChoiceChip>
                  </div>
                </Field>
              ) : (
                <p className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
                  {fmtINR(owedAfter)} will be recorded as pending — someone who handles library fines can collect it later.
                </p>
              )
            )}

            {(action === "return" || action === "lost" || action === "settleFine") && (
              <Field label="Note (optional)">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={action === "settleFine" ? "e.g. receipt no. 214" : ""} />
              </Field>
            )}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          {loan && !presetLoan && action === "return" && (
            <Button variant="ghost" onClick={() => { setLoan(null); setAccession(""); }} disabled={saving} className="gap-1.5 sm:mr-auto">
              <RotateCcw className="h-4 w-4" /> Another book
            </Button>
          )}
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button
            onClick={submit}
            disabled={!loan || saving || !!renewBlocked}
            className={cn("gap-1.5 border-0 text-white", action === "lost" ? "bg-destructive hover:bg-destructive/90" : "bg-gradient-to-r from-primary to-accent")}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <meta.icon className="h-4 w-4" />} {meta.cta}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ChoiceChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
        active ? "border-primary bg-primary text-white" : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
