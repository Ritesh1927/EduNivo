"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BookX, CalendarPlus, IndianRupee, ListChecks, MoreHorizontal, Search, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/EmptyState";
import { cn } from "@/lib/utils";
import { Pager } from "./BooksTab";
import type { LoanAction } from "./LoanActionDialog";
import { libApi, fmtDate, BORROWER_LABEL, LoanStatusPill, FinePill, type LibraryCaps, type Loan } from "./shared";

export type LoansFilter = "active" | "overdue" | "fines" | "returned" | "lost" | "all";

const FILTERS: { id: LoansFilter; label: string }[] = [
  { id: "active", label: "Out now" },
  { id: "overdue", label: "Overdue" },
  { id: "fines", label: "Fines due" },
  { id: "returned", label: "Returned" },
  { id: "lost", label: "Lost" },
  { id: "all", label: "All" },
];

const EMPTY_MESSAGE: Record<LoansFilter, string> = {
  active: "No books are out right now.",
  overdue: "Nothing is overdue.",
  fines: "No fines are due.",
  returned: "No returns yet.",
  lost: "No books have been marked lost.",
  all: "No lending yet.",
};

// `filter` is owned by the page so the Desk's stat cards can open this tab
// on a given filter; the page bumps `reloadKey` after every return/renew.
export function LoansTab({
  caps,
  reloadKey,
  filter,
  onFilterChange,
  onAction,
}: {
  caps: LibraryCaps;
  /** Bumped by the page after any change anywhere; the list re-fetches in place. */
  reloadKey: number;
  filter: LoansFilter;
  onFilterChange: (filter: LoansFilter) => void;
  onAction: (action: LoanAction, loan: Loan) => void;
}) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ loans: Loan[]; total: number; page: number; pages: number } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    const params = new URLSearchParams({ status: filter, page: String(page), limit: "20" });
    if (query) params.set("q", query);
    libApi<{ data: { loans: Loan[]; total: number; page: number; pages: number } }>(`/loans?${params}`)
      .then((res) => {
        // The page emptied out (e.g. its last overdue book returned) -- step back.
        if (page > res.data.pages) setPage(res.data.pages);
        else setData(res.data);
      })
      .catch((err: Error) => toast.error(err.message));
  }, [filter, query, page]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => { onFilterChange(f.id); setPage(1); setData(null); }}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                filter === f.id ? "border-primary bg-primary text-white" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative lg:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Book, borrower, ID or accession no." className="pl-9" />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Book</TableHead>
                <TableHead>Borrower</TableHead>
                <TableHead className="hidden md:table-cell">Issued</TableHead>
                <TableHead>Due / status</TableHead>
                <TableHead className="hidden sm:table-cell">Fine</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 6 }).map((__, j) => <TableCell key={j}><div className="h-4 rounded bg-muted animate-pulse" /></TableCell>)}
                  </TableRow>
                ))
              ) : data.loans.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}><EmptyState icon={ListChecks} message={query ? "Nothing matches your search." : EMPTY_MESSAGE[filter]} /></TableCell>
                </TableRow>
              ) : (
                data.loans.map((l) => {
                  const canIssue = caps.issue && l.status === "issued";
                  const canSettle = caps.fines && l.fineOutstanding > 0;
                  return (
                    <TableRow key={l._id}>
                      <TableCell>
                        <p className="font-medium text-foreground">{l.bookTitle}</p>
                        <p className="font-mono text-xs text-muted-foreground">#{l.accessionNo}</p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-foreground">{l.borrowerName}</p>
                        <p className="text-xs text-muted-foreground">{[BORROWER_LABEL[l.borrowerType], l.borrowerCode, l.borrowerDetail].filter(Boolean).join(" · ")}</p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-sm">
                        {fmtDate(l.issuedAt)}
                        {l.issuedByName && <p className="text-xs text-muted-foreground">by {l.issuedByName}</p>}
                      </TableCell>
                      <TableCell>
                        <p className="text-sm">{l.status === "issued" ? fmtDate(l.dueDate) : fmtDate(l.returnedAt)}</p>
                        <div className="mt-0.5"><LoanStatusPill loan={l} /></div>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell"><FinePill loan={l} /></TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {canIssue && (
                            <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" onClick={() => onAction("return", l)}><Undo2 className="h-3.5 w-3.5" /> Return</Button>
                          )}
                          {(canIssue || canSettle) && (
                            <DropdownMenu>
                              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`More actions for ${l.bookTitle}`} />}>
                                <MoreHorizontal className="h-4 w-4" />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44 rounded-xl">
                                {canIssue && <DropdownMenuItem onClick={() => onAction("renew", l)}><CalendarPlus /> Renew</DropdownMenuItem>}
                                {canSettle && <DropdownMenuItem onClick={() => onAction("settleFine", l)}><IndianRupee /> Settle fine</DropdownMenuItem>}
                                {canIssue && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem variant="destructive" onClick={() => onAction("lost", l)}><BookX /> Mark lost</DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
