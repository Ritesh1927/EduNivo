"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { History, Loader2, MoreHorizontal, Pencil, Plus, Power, Search, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { Field } from "./IssueDialog";
import { Pager } from "./BooksTab";
import { libApi, fmtDate, LoanStatusPill, FinePill, Pill, type LibraryCaps, type Loan, type Member } from "./shared";

interface MembersData {
  members: Member[];
  total: number;
  page: number;
  pages: number;
}

// Borrowers who are not this school's students or staff -- walk-in readers,
// outside members, or every borrower of a library-only organization.
export function MembersTab({
  caps,
  reloadKey,
  onChanged,
}: {
  caps: LibraryCaps;
  /** Bumped by the page after any change anywhere; the list re-fetches in place. */
  reloadKey: number;
  onChanged: () => void;
}) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<MembersData | null>(null);
  const [form, setForm] = useState<Member | "new" | null>(null);
  const [historyFor, setHistoryFor] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    const params = new URLSearchParams({ status, page: String(page), limit: "20" });
    if (query) params.set("q", query);
    libApi<{ data: MembersData }>(`/members?${params}`)
      .then((res) => {
        // The page emptied out (e.g. its last member removed) -- step back.
        if (page > res.data.pages) setPage(res.data.pages);
        else setData(res.data);
      })
      .catch((err: Error) => toast.error(err.message));
  }, [status, query, page]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  // The page bumps reloadKey in response, which re-fetches this list too.
  const refresh = onChanged;

  const toggleActive = async (m: Member) => {
    try {
      await libApi(`/members/${m._id}`, { method: "PATCH", body: { isActive: !m.isActive } });
      toast.success(m.isActive ? `${m.name} deactivated.` : `${m.name} reactivated.`);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await libApi(`/members/${deleting._id}`, { method: "DELETE" });
      toast.success(`${deleting.name} removed.`);
      setDeleting(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        People who borrow but aren&apos;t students or staff here. Students and staff don&apos;t need adding — they&apos;re picked straight from the school&apos;s records when issuing.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone, email or member no." className="pl-9" />
        </div>
        <Select value={status} onValueChange={(v) => { setStatus(v || "active"); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="Active" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
        {(caps.create || caps.issue) && (
          <Button onClick={() => setForm("new")} className="gap-1.5 bg-gradient-to-r from-primary to-accent border-0 text-white">
            <Plus className="h-4 w-4" /> Add member
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead className="hidden md:table-cell">Contact</TableHead>
                <TableHead className="hidden lg:table-cell">ID proof</TableHead>
                <TableHead>Books out</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 5 }).map((__, j) => <TableCell key={j}><div className="h-4 rounded bg-muted animate-pulse" /></TableCell>)}
                  </TableRow>
                ))
              ) : data.members.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <EmptyState icon={UserRound} message={query ? "No one matches your search." : "No outside members yet. They're also added automatically when you issue a book to a new person."} />
                  </TableCell>
                </TableRow>
              ) : (
                data.members.map((m) => (
                  <TableRow key={m._id}>
                    <TableCell>
                      <p className="font-medium text-foreground">{m.name} {!m.isActive && <Pill tone="muted" className="ml-1">Inactive</Pill>}</p>
                      <p className="text-xs text-muted-foreground"><span className="font-mono">{m.memberCode}</span> · since {fmtDate(m.createdAt)}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-sm">
                      <p>{m.phone}</p>
                      {m.email && <p className="text-xs text-muted-foreground">{m.email}</p>}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">{m.idProof || "—"}</TableCell>
                    <TableCell><Pill tone={m.activeLoans > 0 ? "info" : "muted"}>{m.activeLoans}</Pill></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={() => setHistoryFor(m)}><History className="h-3.5 w-3.5" /> Loans</Button>
                        {(caps.edit || caps.delete) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Actions for ${m.name}`} />}>
                              <MoreHorizontal className="h-4 w-4" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44 rounded-xl">
                              {caps.edit && <DropdownMenuItem onClick={() => setForm(m)}><Pencil /> Edit</DropdownMenuItem>}
                              {caps.edit && <DropdownMenuItem onClick={() => toggleActive(m)}><Power /> {m.isActive ? "Deactivate" : "Reactivate"}</DropdownMenuItem>}
                              {caps.delete && (
                                <>
                                  {caps.edit && <DropdownMenuSeparator />}
                                  <DropdownMenuItem variant="destructive" onClick={() => setDeleting(m)}><Trash2 /> Delete</DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}

      {form && <MemberFormDialog member={form === "new" ? null : form} onClose={() => setForm(null)} onSaved={refresh} />}
      {historyFor && <MemberLoansDialog member={historyFor} onClose={() => setHistoryFor(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Only possible for someone who never borrowed. Anyone with history can be deactivated instead."
        confirmLabel="Delete"
        variant="destructive"
        loading={busy}
        onConfirm={remove}
      />
    </div>
  );
}

function MemberFormDialog({ member, onClose, onSaved }: { member: Member | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: member?.name || "",
    phone: member?.phone || "",
    email: member?.email || "",
    address: member?.address || "",
    idProof: member?.idProof || "",
    notes: member?.notes || "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      toast.error("Name and phone number are required.");
      return;
    }
    setSaving(true);
    try {
      if (member) await libApi(`/members/${member._id}`, { method: "PATCH", body: form });
      else await libApi("/members", { method: "POST", body: form });
      toast.success(member ? "Member updated." : "Member added.");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg">{member ? `Edit ${member.name}` : "Add an outside member"}</DialogTitle>
          {!member && <DialogDescription>A member number is assigned automatically.</DialogDescription>}
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name *"><Input value={form.name} onChange={set("name")} autoFocus /></Field>
          <Field label="Phone *"><Input value={form.phone} onChange={set("phone")} inputMode="tel" /></Field>
          <Field label="Email"><Input value={form.email} onChange={set("email")} type="email" /></Field>
          <Field label="ID proof (optional)"><Input value={form.idProof} onChange={set("idProof")} placeholder="e.g. Driving licence DL-04…" /></Field>
          <div className="sm:col-span-2"><Field label="Address"><Input value={form.address} onChange={set("address")} /></Field></div>
          <div className="sm:col-span-2"><Field label="Notes"><Input value={form.notes} onChange={set("notes")} /></Field></div>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving} className="gap-1.5 bg-gradient-to-r from-primary to-accent border-0 text-white">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {member ? "Save changes" : "Add member"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MemberLoansDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const [loans, setLoans] = useState<Loan[] | null>(null);

  useEffect(() => {
    libApi<{ data: { loans: Loan[] } }>(`/loans?status=all&borrowerType=member&borrowerId=${member._id}&limit=100`)
      .then((res) => setLoans(res.data.loans))
      .catch((err: Error) => toast.error(err.message));
  }, [member._id]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg">{member.name}&apos;s loans</DialogTitle>
          <DialogDescription>{member.memberCode} · {member.phone}</DialogDescription>
        </DialogHeader>
        {!loans ? (
          <p className="py-8 text-center text-sm text-muted-foreground"><Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" />Loading…</p>
        ) : loans.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No books borrowed yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {loans.map((l) => (
              <li key={l._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="font-medium text-foreground">{l.bookTitle}</span>
                  <span className="block text-xs text-muted-foreground">
                    #{l.accessionNo} · {fmtDate(l.issuedAt)} → {l.status === "issued" ? `due ${fmtDate(l.dueDate)}` : fmtDate(l.returnedAt)}
                  </span>
                </span>
                <span className="flex items-center gap-1.5"><LoanStatusPill loan={l} /><FinePill loan={l} /></span>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
