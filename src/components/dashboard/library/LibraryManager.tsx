"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlarmClock, BookCheck, BookOpen, BookUp, CalendarPlus, IndianRupee, LayoutDashboard, LibraryBig, Loader2,
  ListChecks, RefreshCw, Settings2, Undo2, UserRound, Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatFilterCard } from "@/components/StatFilterCard";
import { EmptyState } from "@/components/EmptyState";
import { PageLoader } from "@/components/PageLoader";
import { cn } from "@/lib/utils";
import { IssueDialog } from "./IssueDialog";
import { LoanActionDialog, type LoanAction } from "./LoanActionDialog";
import { BooksTab } from "./BooksTab";
import { LoansTab, type LoansFilter } from "./LoansTab";
import { MembersTab } from "./MembersTab";
import { RulesTab } from "./RulesTab";
import { libApi, fmtINR, fmtDate, BORROWER_LABEL, LoanStatusPill, FinePill, type LibraryCaps, type LibrarySettings, type Loan } from "./shared";

interface Overview {
  caps: LibraryCaps;
  settings: LibrarySettings;
  stats: {
    titles: number;
    copies: number;
    available: number;
    issued: number;
    lostOrDamaged: number;
    overdue: number;
    dueToday: number;
    members: number;
    finesPending: number;
  };
  overdue: Loan[];
  dueSoon: Loan[];
  recent: Loan[];
}

type TabId = "desk" | "books" | "loans" | "members" | "rules";

const TABS: { id: TabId; label: string; icon: typeof BookOpen }[] = [
  { id: "desk", label: "Desk", icon: LayoutDashboard },
  { id: "books", label: "Books", icon: LibraryBig },
  { id: "loans", label: "Loans", icon: ListChecks },
  { id: "members", label: "Outside Members", icon: UserRound },
  { id: "rules", label: "Rules", icon: Settings2 },
];

export default function LibraryManager() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [denied, setDenied] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("desk");
  const [loansFilter, setLoansFilter] = useState<LoansFilter>("active");
  // Bumped after any issue/return/edit so every tab re-fetches.
  const [version, setVersion] = useState(0);
  const [issueOpen, setIssueOpen] = useState(false);
  const [loanAction, setLoanAction] = useState<{ action: LoanAction; loan: Loan | null } | null>(null);

  const load = useCallback(() => {
    libApi<{ data: Overview }>("/overview")
      .then((res) => setOverview(res.data))
      .catch((err: Error) => {
        if (/access/i.test(err.message)) setDenied(err.message);
        else toast.error(err.message);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load, version]);

  const changed = () => setVersion((v) => v + 1);
  const openLoans = (filter: LoansFilter) => {
    setLoansFilter(filter);
    setTab("loans");
  };

  if (denied) {
    return (
      <Card>
        <CardContent className="p-0">
          <EmptyState icon={LibraryBig} message={`${denied} Ask your school admin to give your role library access in Roles & Permissions.`} />
        </CardContent>
      </Card>
    );
  }
  if (!overview) return <PageLoader label="Loading library..." />;

  const { caps, settings, stats } = overview;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Library</h1>
          <p className="mt-1 text-sm text-muted-foreground">Books, lending, returns and fines — for students, staff and outside members.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {caps.issue && (
            <>
              <Button variant="outline" className="gap-1.5" onClick={() => setLoanAction({ action: "return", loan: null })}>
                <Undo2 className="h-4 w-4" /> Return
              </Button>
              <Button className="gap-1.5 bg-gradient-to-r from-primary to-accent border-0 text-white" onClick={() => setIssueOpen(true)}>
                <BookUp className="h-4 w-4" /> Issue book
              </Button>
            </>
          )}
          <Button variant="outline" size="icon" onClick={changed} aria-label="Refresh"><RefreshCw className="h-4 w-4" /></Button>
        </div>
      </div>

      {/* Same pill tab bar as Fees. */}
      <div className="inline-flex w-fit flex-wrap items-center justify-center gap-1 rounded-full border border-border/60 bg-muted/60 p-1.5 text-muted-foreground shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] max-lg:w-full max-lg:flex-nowrap max-lg:justify-start max-lg:overflow-x-auto max-lg:[scrollbar-width:none] max-lg:[&::-webkit-scrollbar]:hidden">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "relative inline-flex items-center justify-center gap-1.5 rounded-full border border-transparent px-4 py-2 text-sm font-semibold whitespace-nowrap transition-all duration-300 max-lg:shrink-0",
              tab === t.id
                ? "bg-gradient-to-br from-primary to-accent text-white shadow-[0_4px_14px_-2px_rgba(79,70,229,0.45)]"
                : "text-muted-foreground hover:text-foreground hover:bg-card/60",
            )}
          >
            <t.icon className="h-4 w-4" />{t.label}
          </button>
        ))}
      </div>

      {tab === "desk" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatFilterCard icon={LibraryBig} color="#6366F1" colorDark="#4F46E5" value={stats.titles} label="Books (titles)" sublabel={`${stats.copies} physical ${stats.copies === 1 ? "copy" : "copies"}`} onClick={() => setTab("books")} />
            <StatFilterCard icon={BookCheck} color="#16A34A" colorDark="#15803D" value={stats.available} label="On the shelf" sublabel={stats.lostOrDamaged > 0 ? `${stats.lostOrDamaged} lost or damaged` : "Ready to issue"} />
            <StatFilterCard icon={BookUp} color="#0EA5E9" colorDark="#0284C7" value={stats.issued} label="Out on loan" sublabel={`${stats.dueToday} due today`} onClick={() => openLoans("active")} />
            <StatFilterCard icon={AlarmClock} color="#EF4444" colorDark="#DC2626" value={stats.overdue} label="Overdue" sublabel="Past their due date" onClick={() => openLoans("overdue")} />
            <StatFilterCard icon={IndianRupee} color="#F59E0B" colorDark="#D97706" value={fmtINR(stats.finesPending)} label="Fines due" sublabel={settings.finePerDay > 0 ? `${fmtINR(settings.finePerDay)} per late day` : "Late fines are off"} onClick={() => openLoans("fines")} />
            <StatFilterCard icon={Users} color="#8B5CF6" colorDark="#7C3AED" value={stats.members} label="Outside members" sublabel="Non-student, non-staff borrowers" onClick={() => setTab("members")} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <LoanListCard
              title="Overdue"
              icon={AlarmClock}
              loans={overview.overdue}
              empty="Nothing overdue."
              caps={caps}
              onAction={(action, loan) => setLoanAction({ action, loan })}
              onViewAll={stats.overdue > overview.overdue.length ? () => openLoans("overdue") : undefined}
            />
            <LoanListCard
              title="Due in the next 3 days"
              icon={CalendarPlus}
              loans={overview.dueSoon}
              empty="Nothing due in the next 3 days."
              caps={caps}
              onAction={(action, loan) => setLoanAction({ action, loan })}
            />
          </div>

          <Card>
            <CardContent className="p-5">
              <h2 className="mb-3 text-base font-semibold text-foreground">Recent activity</h2>
              {overview.recent.length === 0 ? (
                <EmptyState icon={BookOpen} message={caps.create ? "No lending yet. Add books under the Books tab, then issue them from here." : "No lending yet."} className="py-8" />
              ) : (
                <ul className="divide-y divide-border">
                  {overview.recent.map((l) => (
                    <li key={l._id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <span className="min-w-0">
                        <span className="font-medium text-foreground">{l.bookTitle}</span>
                        <span className="text-muted-foreground"> · {l.borrowerName} ({BORROWER_LABEL[l.borrowerType]})</span>
                      </span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {l.status === "issued" ? `Issued ${fmtDate(l.issuedAt)}` : `${l.status === "lost" ? "Lost" : "Returned"} ${fmtDate(l.returnedAt)}`}
                        <LoanStatusPill loan={l} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Every list re-fetches in place when `version` bumps (after an issue,
          return, edit or Refresh) -- no remount, so an open book/member dialog,
          the search box and the current page all survive the refresh. */}
      {tab === "books" && <BooksTab caps={caps} settings={settings} reloadKey={version} onChanged={changed} />}
      {tab === "loans" && (
        <LoansTab caps={caps} reloadKey={version} filter={loansFilter} onFilterChange={setLoansFilter} onAction={(action, loan) => setLoanAction({ action, loan })} />
      )}
      {tab === "members" && <MembersTab caps={caps} reloadKey={version} onChanged={changed} />}
      {tab === "rules" && <RulesTab caps={caps} settings={settings} onSaved={changed} />}

      {issueOpen && <IssueDialog open onOpenChange={setIssueOpen} settings={settings} onIssued={changed} />}
      {loanAction && (
        <LoanActionDialog
          action={loanAction.action}
          loan={loanAction.loan}
          caps={caps}
          settings={settings}
          onClose={() => setLoanAction(null)}
          onDone={changed}
        />
      )}
    </div>
  );
}

function LoanListCard({
  title,
  icon: Icon,
  loans,
  empty,
  caps,
  onAction,
  onViewAll,
}: {
  title: string;
  icon: typeof BookOpen;
  loans: Loan[];
  empty: string;
  caps: LibraryCaps;
  onAction: (action: LoanAction, loan: Loan) => void;
  onViewAll?: () => void;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground"><Icon className="h-4 w-4 text-primary" /> {title}</h2>
          {onViewAll && <button type="button" onClick={onViewAll} className="text-sm font-medium text-primary hover:underline">View all</button>}
        </div>
        {loans.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="divide-y divide-border">
            {loans.map((l) => (
              <li key={l._id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{l.bookTitle} <span className="font-mono text-xs text-muted-foreground">#{l.accessionNo}</span></p>
                  <p className="truncate text-xs text-muted-foreground">{l.borrowerName} · {BORROWER_LABEL[l.borrowerType]}{l.borrowerDetail ? ` · ${l.borrowerDetail}` : ""} · due {fmtDate(l.dueDate)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <LoanStatusPill loan={l} />
                  <FinePill loan={l} />
                  {caps.issue && (
                    <>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onAction("renew", l)}>Renew</Button>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => onAction("return", l)}>Return</Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function SpinnerRow() {
  return <p className="py-10 text-center text-sm text-muted-foreground"><Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" />Loading…</p>;
}
