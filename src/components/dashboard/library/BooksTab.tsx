"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BookUp, ChevronLeft, ChevronRight, LibraryBig, Loader2, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { Field, IssueDialog } from "./IssueDialog";
import {
  libApi, fmtINR, fmtDate, BORROWER_LABEL, COPY_STATUS_LABEL, COPY_STATUS_TONE, Pill, LoanStatusPill,
  type BookRow, type CopyRow, type CopyStatus, type LibraryCaps, type LibrarySettings, type Loan,
} from "./shared";

interface BooksResponse {
  data: { books: BookRow[]; total: number; page: number; pages: number; categories: string[] };
}

export function BooksTab({
  caps,
  settings,
  reloadKey,
  onChanged,
}: {
  caps: LibraryCaps;
  settings: LibrarySettings;
  /** Bumped by the page after any change anywhere; the list re-fetches in place. */
  reloadKey: number;
  onChanged: () => void;
}) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BooksResponse["data"] | null>(null);
  const [formBook, setFormBook] = useState<BookRow | "new" | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (query) params.set("q", query);
    if (category !== "all") params.set("category", category);
    libApi<BooksResponse>(`/books?${params}`)
      .then((res) => {
        // The page emptied out (e.g. its last book deleted) -- step back.
        if (page > res.data.pages) setPage(res.data.pages);
        else setData(res.data);
      })
      .catch((err: Error) => toast.error(err.message));
  }, [query, category, page]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  // The page bumps reloadKey in response, which re-fetches this list too.
  const refresh = onChanged;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, author, ISBN or accession no." className="pl-9" />
        </div>
        <Select value={category} onValueChange={(v) => { setCategory(v || "all"); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {(data?.categories || []).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        {caps.create && (
          <Button onClick={() => setFormBook("new")} className="gap-1.5 bg-gradient-to-r from-primary to-accent border-0 text-white">
            <Plus className="h-4 w-4" /> Add book
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Book</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="hidden md:table-cell">Shelf</TableHead>
                <TableHead>Copies</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 4 }).map((__, j) => <TableCell key={j} className={j === 1 || j === 2 ? "hidden md:table-cell" : ""}><div className="h-4 rounded bg-muted animate-pulse" /></TableCell>)}
                  </TableRow>
                ))
              ) : data.books.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4}>
                    <EmptyState icon={LibraryBig} message={query || category !== "all" ? "No books match your search." : caps.create ? "No books yet — add your first one." : "No books yet."} />
                  </TableCell>
                </TableRow>
              ) : (
                data.books.map((b) => (
                  <TableRow key={b._id} className="cursor-pointer" onClick={() => setDetailId(b._id)}>
                    <TableCell>
                      <p className="font-medium text-foreground">{b.title}</p>
                      <p className="text-xs text-muted-foreground">{[b.authors, b.isbn && `ISBN ${b.isbn}`].filter(Boolean).join(" · ") || "—"}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-sm">{b.category || "—"}</TableCell>
                    <TableCell className="hidden md:table-cell text-sm">{b.shelf || "—"}</TableCell>
                    <TableCell>
                      <Pill tone={b.available > 0 ? "success" : b.copies > 0 ? "warning" : "muted"}>
                        {b.available} of {b.copies} on shelf
                      </Pill>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}

      {formBook && (
        <BookFormDialog book={formBook === "new" ? null : formBook} onClose={() => setFormBook(null)} onSaved={(id) => { refresh(); if (formBook === "new" && id) setDetailId(id); }} />
      )}
      {detailId && (
        <BookDetailDialog
          bookId={detailId}
          caps={caps}
          settings={settings}
          onClose={() => setDetailId(null)}
          onEdit={(b) => setFormBook(b)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between">
      <p className="text-sm text-muted-foreground">{total} total · page {page} of {pages}</p>
      <div className="flex gap-1">
        <Button variant="outline" size="icon" className="h-8 w-8" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" size="icon" className="h-8 w-8" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

const EMPTY_FORM = { title: "", authors: "", isbn: "", publisher: "", edition: "", publishYear: "", language: "", category: "", shelf: "", price: "", description: "" };

function BookFormDialog({ book, onClose, onSaved }: { book: BookRow | null; onClose: () => void; onSaved: (id?: string) => void }) {
  const [form, setForm] = useState(
    book
      ? { ...EMPTY_FORM, ...Object.fromEntries(Object.entries(book).map(([k, v]) => [k, v === null || v === undefined ? "" : String(v)])) }
      : EMPTY_FORM,
  );
  const [copies, setCopies] = useState("1");
  const [manualNos, setManualNos] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof EMPTY_FORM) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    if (!form.title.trim()) {
      toast.error("Title is required.");
      return;
    }
    const fields = {
      title: form.title,
      authors: form.authors,
      isbn: form.isbn,
      publisher: form.publisher,
      edition: form.edition,
      publishYear: form.publishYear.trim() ? Number(form.publishYear) : null,
      language: form.language,
      category: form.category,
      shelf: form.shelf,
      price: form.price.trim() ? Number(form.price) : 0,
      description: form.description,
    };
    setSaving(true);
    try {
      if (book) {
        await libApi(`/books/${book._id}`, { method: "PATCH", body: fields });
        toast.success("Book updated.");
        onSaved();
      } else {
        const accessionNos = manualNos.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
        const res = await libApi<{ data: { _id: string; accessionNos: string[] } }>("/books", {
          method: "POST",
          body: { ...fields, copies: Math.max(1, Number(copies) || 1), ...(accessionNos.length > 0 ? { accessionNos } : {}) },
        });
        toast.success(`Book added with ${res.data.accessionNos.length} cop${res.data.accessionNos.length === 1 ? "y" : "ies"}: ${res.data.accessionNos.join(", ")}`);
        onSaved(res.data._id);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg">{book ? "Edit book" : "Add a book"}</DialogTitle>
          {!book && <DialogDescription>Each physical copy gets its own accession number — the number you stamp or barcode on it.</DialogDescription>}
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Title *"><Input value={form.title} onChange={set("title")} autoFocus /></Field></div>
          <Field label="Author(s)"><Input value={form.authors} onChange={set("authors")} /></Field>
          <Field label="ISBN"><Input value={form.isbn} onChange={set("isbn")} /></Field>
          <Field label="Category"><Input value={form.category} onChange={set("category")} placeholder="e.g. Fiction, Science, Reference" /></Field>
          <Field label="Shelf / rack"><Input value={form.shelf} onChange={set("shelf")} placeholder="e.g. Rack 3 / Shelf B" /></Field>
          <Field label="Publisher"><Input value={form.publisher} onChange={set("publisher")} /></Field>
          <Field label="Edition"><Input value={form.edition} onChange={set("edition")} /></Field>
          <Field label="Year published"><Input value={form.publishYear} onChange={set("publishYear")} inputMode="numeric" /></Field>
          <Field label="Language"><Input value={form.language} onChange={set("language")} /></Field>
          <Field label="Price per copy (₹) — used if a copy is lost"><Input value={form.price} onChange={set("price")} type="number" min={0} /></Field>
          <div className="sm:col-span-2"><Field label="Description"><Textarea value={form.description} onChange={set("description")} rows={2} /></Field></div>
        </div>
        {!book && (
          <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-[8rem_1fr]">
            <Field label="Copies"><Input type="number" min={1} max={200} value={copies} onChange={(e) => setCopies(e.target.value)} disabled={manualNos.trim().length > 0} /></Field>
            <Field label="Accession numbers (optional — leave blank to auto-number)">
              <Input value={manualNos} onChange={(e) => setManualNos(e.target.value)} placeholder="e.g. 1201, 1202, 1203" className="font-mono" />
            </Field>
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving} className="gap-1.5 bg-gradient-to-r from-primary to-accent border-0 text-white">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {book ? "Save changes" : "Add book"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface BookDetail {
  book: BookRow;
  copies: CopyRow[];
  history: Loan[];
}

function BookDetailDialog({
  bookId,
  caps,
  settings,
  onClose,
  onEdit,
  onChanged,
}: {
  bookId: string;
  caps: LibraryCaps;
  settings: LibrarySettings;
  onClose: () => void;
  onEdit: (book: BookRow) => void;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<BookDetail | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addCount, setAddCount] = useState("1");
  const [addNos, setAddNos] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteCopy, setDeleteCopy] = useState<CopyRow | null>(null);
  const [issueCopy, setIssueCopy] = useState<CopyRow | null>(null);

  const load = useCallback(() => {
    libApi<{ data: BookDetail }>(`/books/${bookId}`)
      .then((res) => setDetail(res.data))
      .catch((err: Error) => toast.error(err.message));
  }, [bookId]);

  useEffect(() => {
    load();
  }, [load]);

  const after = () => {
    load();
    onChanged();
  };

  const addCopies = async () => {
    const accessionNos = addNos.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    setBusy(true);
    try {
      const res = await libApi<{ data: { accessionNos: string[] } }>(`/books/${bookId}/copies`, {
        method: "POST",
        body: { copies: Math.max(1, Number(addCount) || 1), ...(accessionNos.length > 0 ? { accessionNos } : {}) },
      });
      toast.success(`Added: ${res.data.accessionNos.join(", ")}`);
      setAddOpen(false);
      setAddCount("1");
      setAddNos("");
      after();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add copies.");
    } finally {
      setBusy(false);
    }
  };

  const setCopyStatus = async (copy: CopyRow, status: Exclude<CopyStatus, "issued">) => {
    try {
      await libApi(`/copies/${copy._id}`, { method: "PATCH", body: { status } });
      toast.success(`Copy ${copy.accessionNo} marked ${COPY_STATUS_LABEL[status].toLowerCase()}.`);
      after();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update.");
    }
  };

  const removeCopy = async () => {
    if (!deleteCopy) return;
    setBusy(true);
    try {
      await libApi(`/copies/${deleteCopy._id}`, { method: "DELETE" });
      toast.success(`Copy ${deleteCopy.accessionNo} removed.`);
      setDeleteCopy(null);
      after();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove.");
    } finally {
      setBusy(false);
    }
  };

  const removeBook = async () => {
    setBusy(true);
    try {
      await libApi(`/books/${bookId}`, { method: "DELETE" });
      toast.success("Book removed.");
      setConfirmDelete(false);
      onChanged();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove.");
    } finally {
      setBusy(false);
    }
  };

  const book = detail?.book;

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-3xl rounded-2xl max-h-[90vh] overflow-y-auto">
          {!detail || !book ? (
            <>
              <DialogHeader><DialogTitle className="text-lg">Loading…</DialogTitle></DialogHeader>
              <p className="py-10 text-center text-sm text-muted-foreground"><Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" />Loading…</p>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8 text-lg">{book.title}</DialogTitle>
                <DialogDescription>
                  {[book.authors, book.category, book.shelf && `Shelf ${book.shelf}`, book.isbn && `ISBN ${book.isbn}`].filter(Boolean).join(" · ") || "No details yet"}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
                {[
                  ["Publisher", book.publisher],
                  ["Edition", book.edition],
                  ["Year", book.publishYear ? String(book.publishYear) : ""],
                  ["Price / copy", book.price ? fmtINR(book.price) : ""],
                ].map(([k, v]) => (
                  <div key={k}>
                    <p className="text-xs text-muted-foreground">{k}</p>
                    <p className="font-medium text-foreground">{v || "—"}</p>
                  </div>
                ))}
              </div>
              {book.description && <p className="text-sm text-muted-foreground">{book.description}</p>}

              <div className="flex flex-wrap gap-2">
                {caps.edit && <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { onEdit(book); onClose(); }}><Pencil className="h-3.5 w-3.5" /> Edit details</Button>}
                {caps.create && <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setAddOpen((v) => !v)}><Plus className="h-3.5 w-3.5" /> Add copies</Button>}
                {caps.delete && <Button variant="outline" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}><Trash2 className="h-3.5 w-3.5" /> Delete book</Button>}
              </div>

              {addOpen && (
                <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-[7rem_1fr_auto] sm:items-end">
                  <Field label="Copies"><Input type="number" min={1} max={200} value={addCount} onChange={(e) => setAddCount(e.target.value)} disabled={addNos.trim().length > 0} /></Field>
                  <Field label="Accession numbers (optional)"><Input value={addNos} onChange={(e) => setAddNos(e.target.value)} placeholder="auto-number if blank" className="font-mono" /></Field>
                  <Button onClick={addCopies} disabled={busy} className="gap-1.5">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Add</Button>
                </div>
              )}

              <div>
                <h3 className="mb-2 text-sm font-semibold text-foreground">Copies ({detail.copies.length})</h3>
                <div className="overflow-hidden rounded-xl border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Accession no.</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="hidden sm:table-cell">With</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.copies.length === 0 ? (
                        <TableRow><TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">No copies.</TableCell></TableRow>
                      ) : (
                        detail.copies.map((c) => (
                          <TableRow key={c._id}>
                            <TableCell className="font-mono text-sm font-semibold">{c.accessionNo}</TableCell>
                            <TableCell>{c.loan ? <LoanStatusPill loan={c.loan} /> : <Pill tone={COPY_STATUS_TONE[c.status]}>{COPY_STATUS_LABEL[c.status]}</Pill>}</TableCell>
                            <TableCell className="hidden sm:table-cell text-sm">
                              {c.loan ? (
                                <span>{c.loan.borrowerName} <span className="text-xs text-muted-foreground">· due {fmtDate(c.loan.dueDate)}</span></span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                {c.status === "available" && caps.issue && (
                                  <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" onClick={() => setIssueCopy(c)}><BookUp className="h-3.5 w-3.5" /> Issue</Button>
                                )}
                                {c.status !== "issued" && (caps.edit || caps.delete) && (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Actions for copy ${c.accessionNo}`} />}>
                                      <MoreHorizontal className="h-4 w-4" />
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-48 rounded-xl">
                                      {caps.edit && (["available", "damaged", "lost", "withdrawn"] as const)
                                        .filter((s) => s !== c.status)
                                        .map((s) => (
                                          <DropdownMenuItem key={s} onClick={() => setCopyStatus(c, s)}>Mark {COPY_STATUS_LABEL[s].toLowerCase()}</DropdownMenuItem>
                                        ))}
                                      {caps.delete && (
                                        <>
                                          {caps.edit && <DropdownMenuSeparator />}
                                          <DropdownMenuItem variant="destructive" onClick={() => setDeleteCopy(c)}><Trash2 /> Remove copy</DropdownMenuItem>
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
                </div>
              </div>

              {detail.history.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">Lending history</h3>
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {detail.history.map((l) => (
                      <li key={l._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0">
                          <span className="font-medium text-foreground">{l.borrowerName}</span>
                          <span className="text-xs text-muted-foreground"> · {BORROWER_LABEL[l.borrowerType]} · #{l.accessionNo} · {fmtDate(l.issuedAt)}{l.returnedAt ? ` → ${fmtDate(l.returnedAt)}` : ""}</span>
                        </span>
                        <LoanStatusPill loan={l} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete "${book?.title}"?`}
        description="All its copies are removed from the catalog. Past lending records stay in the history."
        confirmLabel="Delete book"
        variant="destructive"
        loading={busy}
        onConfirm={removeBook}
      />
      <ConfirmDialog
        open={!!deleteCopy}
        onOpenChange={(o) => !o && setDeleteCopy(null)}
        title={`Remove copy ${deleteCopy?.accessionNo}?`}
        description="Use this for a copy entered by mistake. For a worn-out copy, “Mark withdrawn” keeps a record instead."
        confirmLabel="Remove copy"
        variant="destructive"
        loading={busy}
        onConfirm={removeCopy}
      />
      {issueCopy && book && (
        <IssueDialog
          open
          onOpenChange={(o) => !o && setIssueCopy(null)}
          settings={settings}
          presetCopy={{ _id: issueCopy._id, accessionNo: issueCopy.accessionNo, title: book.title, authors: book.authors, shelf: book.shelf }}
          onIssued={after}
        />
      )}
    </>
  );
}
