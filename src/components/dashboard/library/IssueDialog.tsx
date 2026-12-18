"use client";

import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertTriangle, BookOpen, GraduationCap, Loader2, Plus, ScanBarcode, Search, UserPlus, UserRound, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  libApi, fmtINR, dateInputValue, BORROWER_LABEL,
  type Borrower, type BorrowerType, type CopySearchRow, type LibrarySettings, type Loan, type Member,
} from "./shared";

interface PickedCopy {
  _id: string;
  accessionNo: string;
  title: string;
  authors: string;
  shelf: string;
}

const TYPE_TABS: { type: BorrowerType; label: string; icon: typeof Users }[] = [
  { type: "student", label: "Student", icon: GraduationCap },
  { type: "staff", label: "Staff", icon: Users },
  { type: "member", label: "Outside person", icon: UserRound },
];

const EMPTY_PERSON = { name: "", phone: "", email: "", address: "", idProof: "" };

/** Runs `fn` 250ms after `value` stops changing. */
function useDebounced<T>(value: T, delay = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

// Mount this only while it is open (`{open && <IssueDialog … />}`) -- every
// issue then starts from a clean slate without resetting state in an effect.
export function IssueDialog({
  open,
  onOpenChange,
  settings,
  presetCopy,
  onIssued,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: LibrarySettings;
  /** Pre-selects a copy (when issuing from a book's copy list). */
  presetCopy?: PickedCopy | null;
  onIssued: (loan: Loan) => void;
}) {
  const [type, setType] = useState<BorrowerType>("student");
  const [borrowerQuery, setBorrowerQuery] = useState("");
  const [borrowers, setBorrowers] = useState<Borrower[] | null>(null);
  const [borrower, setBorrower] = useState<Borrower | null>(null);
  const [newPerson, setNewPerson] = useState<typeof EMPTY_PERSON | null>(null);
  const [savingPerson, setSavingPerson] = useState(false);

  const [copyQuery, setCopyQuery] = useState("");
  const [copies, setCopies] = useState<CopySearchRow[] | null>(null);
  const [copy, setCopy] = useState<PickedCopy | null>(presetCopy || null);

  const [dueDate, setDueDate] = useState(dateInputValue(settings.loanDays));
  const [notes, setNotes] = useState("");
  const [issuing, setIssuing] = useState(false);
  const copyInputRef = useRef<HTMLInputElement>(null);

  const debouncedBorrowerQuery = useDebounced(borrowerQuery);
  const debouncedCopyQuery = useDebounced(copyQuery);

  useEffect(() => {
    if (!open || borrower) return;
    let cancelled = false;
    libApi<{ data: Borrower[] }>(`/borrowers?type=${type}&q=${encodeURIComponent(debouncedBorrowerQuery)}`)
      .then((res) => !cancelled && setBorrowers(res.data))
      .catch((err) => !cancelled && toast.error(err.message));
    return () => {
      cancelled = true;
    };
  }, [open, type, debouncedBorrowerQuery, borrower]);

  useEffect(() => {
    if (!open || copy || !debouncedCopyQuery.trim()) return;
    let cancelled = false;
    libApi<{ data: CopySearchRow[] }>(`/copies?status=available&q=${encodeURIComponent(debouncedCopyQuery.trim())}`)
      .then((res) => !cancelled && setCopies(res.data))
      .catch((err) => !cancelled && toast.error(err.message));
    return () => {
      cancelled = true;
    };
  }, [open, debouncedCopyQuery, copy]);

  const pickCopy = (c: CopySearchRow) => {
    setCopy({ _id: c._id, accessionNo: c.accessionNo, title: c.book.title, authors: c.book.authors, shelf: c.book.shelf });
    setCopyQuery("");
    setCopies(null);
  };

  // A barcode scanner "types" the accession number then presses Enter --
  // pick the exact match straight away if there is one.
  const onCopyEnter = async () => {
    const q = copyQuery.trim();
    if (!q) return;
    try {
      const res = await libApi<{ data: CopySearchRow[] }>(`/copies?status=available&q=${encodeURIComponent(q)}`);
      const exact = res.data.find((c) => c.accessionNo === q.toUpperCase());
      if (exact) pickCopy(exact);
      else setCopies(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Search failed.");
    }
  };

  const savePerson = async () => {
    if (!newPerson) return;
    if (!newPerson.name.trim() || !newPerson.phone.trim()) {
      toast.error("Name and phone number are required.");
      return;
    }
    setSavingPerson(true);
    try {
      const res = await libApi<{ data: Member }>("/members", { method: "POST", body: newPerson });
      const m = res.data;
      setBorrower({ id: m._id, type: "member", name: m.name, code: m.memberCode, detail: m.phone, activeLoans: 0, overdueLoans: 0, pendingFine: 0, limit: settings.maxBooksMember });
      setNewPerson(null);
      toast.success(`${m.name} registered as ${m.memberCode}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSavingPerson(false);
    }
  };

  const issue = async () => {
    if (!borrower || !copy) return;
    setIssuing(true);
    try {
      const res = await libApi<{ data: Loan }>("/loans", {
        method: "POST",
        body: { copyId: copy._id, borrowerType: borrower.type, borrowerId: borrower.id, dueDate, notes },
      });
      toast.success(`"${copy.title}" issued to ${borrower.name}.`);
      onIssued(res.data);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to issue.");
    } finally {
      setIssuing(false);
    }
  };

  const atLimit = borrower ? borrower.activeLoans >= borrower.limit : false;

  // Group copy search results by book so each title shows once with its
  // available accession numbers as chips.
  const groups: { book: CopySearchRow["book"]; copies: CopySearchRow[] }[] = [];
  for (const c of copies || []) {
    const g = groups.find((x) => x.book._id === c.book._id);
    if (g) g.copies.push(c);
    else groups.push({ book: c.book, copies: [c] });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !issuing && onOpenChange(o)}>
      <DialogContent className="sm:max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg"><BookOpen className="h-5 w-5 text-primary" /> Issue a book</DialogTitle>
          <DialogDescription>Choose who is borrowing, then the copy being handed over.</DialogDescription>
        </DialogHeader>

        {/* 1. Borrower */}
        <section className="space-y-3">
          <StepLabel n={1} label="Who is borrowing?" />
          {borrower ? (
            <div className={cn("rounded-xl border p-3.5", atLimit || borrower.overdueLoans > 0 ? "border-warning/40 bg-warning/5" : "border-primary/25 bg-primary/5")}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{borrower.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {BORROWER_LABEL[borrower.type]}{borrower.code ? ` · ${borrower.code}` : ""}{borrower.detail ? ` · ${borrower.detail}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Books out: <span className="font-semibold text-foreground">{borrower.activeLoans} of {borrower.limit}</span>
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setBorrower(null)} className="shrink-0 gap-1"><X className="h-3.5 w-3.5" /> Change</Button>
              </div>
              {(atLimit || borrower.overdueLoans > 0 || borrower.pendingFine > 0) && (
                <div className="mt-2.5 space-y-1 text-xs text-warning">
                  {atLimit && <p className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> Already at the borrowing limit — a book must come back first.</p>}
                  {borrower.overdueLoans > 0 && <p className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> Has {borrower.overdueLoans} overdue book{borrower.overdueLoans === 1 ? "" : "s"}.</p>}
                  {borrower.pendingFine > 0 && <p className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> Owes {fmtINR(borrower.pendingFine)} in library fines.</p>}
                </div>
              )}
            </div>
          ) : newPerson ? (
            <div className="space-y-3 rounded-xl border border-border p-4">
              <p className="text-sm font-semibold text-foreground">New outside borrower</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Full name *"><Input value={newPerson.name} onChange={(e) => setNewPerson({ ...newPerson, name: e.target.value })} autoFocus /></Field>
                <Field label="Phone *"><Input value={newPerson.phone} onChange={(e) => setNewPerson({ ...newPerson, phone: e.target.value })} inputMode="tel" /></Field>
                <Field label="Email"><Input value={newPerson.email} onChange={(e) => setNewPerson({ ...newPerson, email: e.target.value })} type="email" /></Field>
                <Field label="ID proof (optional)"><Input value={newPerson.idProof} onChange={(e) => setNewPerson({ ...newPerson, idProof: e.target.value })} placeholder="e.g. Driving licence DL-04…" /></Field>
              </div>
              <Field label="Address"><Input value={newPerson.address} onChange={(e) => setNewPerson({ ...newPerson, address: e.target.value })} /></Field>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setNewPerson(null)} disabled={savingPerson}>Cancel</Button>
                <Button size="sm" onClick={savePerson} disabled={savingPerson} className="gap-1.5">
                  {savingPerson ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />} Save &amp; select
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {TYPE_TABS.map((t) => (
                  <button
                    key={t.type}
                    type="button"
                    onClick={() => { setType(t.type); setBorrowers(null); }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                      type === t.type ? "border-primary bg-primary text-white" : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <t.icon className="h-4 w-4" /> {t.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={borrowerQuery}
                    onChange={(e) => setBorrowerQuery(e.target.value)}
                    placeholder={type === "student" ? "Name, student ID, admission or roll no." : type === "staff" ? "Name, staff ID, email or phone" : "Name, phone or member no."}
                    className="pl-9"
                  />
                </div>
                {type === "member" && (
                  <Button variant="outline" onClick={() => setNewPerson({ ...EMPTY_PERSON, name: borrowerQuery })} className="shrink-0 gap-1.5">
                    <Plus className="h-4 w-4" /> New person
                  </Button>
                )}
              </div>
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {borrowers === null ? (
                  <p className="py-4 text-center text-sm text-muted-foreground"><Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" />Searching…</p>
                ) : borrowers.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    {type === "member" ? "No one found — add them with “New person”." : "No one found."}
                  </p>
                ) : (
                  borrowers.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBorrower(b)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">{b.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{[b.code, b.detail].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className={cn("shrink-0 text-xs", b.activeLoans >= b.limit ? "font-semibold text-warning" : "text-muted-foreground")}>
                        {b.activeLoans}/{b.limit} out{b.overdueLoans > 0 ? ` · ${b.overdueLoans} overdue` : ""}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* 2. Copy */}
        <section className="space-y-3 border-t border-border pt-4">
          <StepLabel n={2} label="Which book?" />
          {copy ? (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{copy.title}</p>
                <p className="text-xs text-muted-foreground">
                  Accession no. <span className="font-mono font-semibold text-foreground">{copy.accessionNo}</span>
                  {copy.authors ? ` · ${copy.authors}` : ""}{copy.shelf ? ` · Shelf ${copy.shelf}` : ""}
                </p>
              </div>
              {!presetCopy && <Button variant="ghost" size="sm" onClick={() => { setCopy(null); setTimeout(() => copyInputRef.current?.focus(), 0); }} className="shrink-0 gap-1"><X className="h-3.5 w-3.5" /> Change</Button>}
            </div>
          ) : (
            <>
              <div className="relative">
                <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={copyInputRef}
                  value={copyQuery}
                  onChange={(e) => setCopyQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onCopyEnter(); } }}
                  placeholder="Title, author or ISBN — or scan / type the accession no."
                  className="pl-9"
                />
              </div>
              {copyQuery.trim() && (
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {copies === null ? (
                    <p className="py-3 text-center text-sm text-muted-foreground"><Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" />Searching…</p>
                  ) : groups.length === 0 ? (
                    <p className="py-3 text-center text-sm text-muted-foreground">No available copy matches. It may already be issued.</p>
                  ) : (
                    groups.map((g) => (
                      <div key={g.book._id} className="rounded-lg border border-border px-3 py-2.5">
                        <p className="text-sm font-medium text-foreground">{g.book.title}</p>
                        <p className="text-xs text-muted-foreground">{[g.book.authors, g.book.shelf && `Shelf ${g.book.shelf}`].filter(Boolean).join(" · ")}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {g.copies.map((c) => (
                            <button
                              key={c._id}
                              type="button"
                              onClick={() => pickCopy(c)}
                              className="rounded-md border border-border px-2 py-1 font-mono text-xs font-semibold text-foreground hover:border-primary hover:bg-primary/5"
                            >
                              {c.accessionNo}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </section>

        {/* 3. Due date */}
        <section className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          <Field label={`Due date (default ${settings.loanDays} days)`}>
            <Input type="date" value={dueDate} min={dateInputValue(0)} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="Note (optional)">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. cover slightly torn" />
          </Field>
        </section>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={issuing}>Cancel</Button>
          <Button onClick={issue} disabled={!borrower || !copy || atLimit || issuing} className="gap-1.5 bg-gradient-to-r from-primary to-accent border-0 text-white">
            {issuing ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />} Issue book
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StepLabel({ n, label }: { n: number; label: string }) {
  return (
    <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">{n}</span>
      {label}
    </p>
  );
}

/**
 * A captioned form row. A lone input gets the caption as its real <label>
 * (so screen readers announce "Phone, edit text"); anything else -- a row of
 * choice chips -- is announced as a group named by the caption instead.
 */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  const autoId = useId();
  const input =
    isValidElement<{ id?: string }>(children) &&
    (children.type === Input || children.type === Textarea || children.type === "input" || children.type === "textarea")
      ? children
      : null;

  if (input) {
    const inputId = input.props.id ?? autoId;
    return (
      <div className="space-y-1.5">
        <Label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">{label}</Label>
        {cloneElement(input, { id: inputId })}
      </div>
    );
  }
  return (
    <div role="group" aria-labelledby={autoId} className="space-y-1.5">
      <Label id={autoId} className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
