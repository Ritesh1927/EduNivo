"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BookOpen, LibraryBig } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/EmptyState";
import { PageLoader } from "@/components/PageLoader";
import { libApi, fmtDate, fmtINR, LoanStatusPill, FinePill, type Loan } from "./shared";

interface MyLibrary {
  children: { id: string; name: string; class: string; section: string }[];
  loanDays: number;
  finePerDay: number;
  open: Loan[];
  history: Loan[];
}

// Parent view: read-only list of the library books each child has out.
export default function ParentLibrary() {
  const [data, setData] = useState<MyLibrary | null>(null);

  useEffect(() => {
    libApi<{ data: MyLibrary }>("/my")
      .then((res) => setData(res.data))
      .catch((err: Error) => toast.error(err.message));
  }, []);

  if (!data) return <PageLoader label="Loading library..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Library</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Books your {data.children.length === 1 ? "child has" : "children have"} borrowed from the school library.
          {data.finePerDay > 0 && ` Late returns are fined ${fmtINR(data.finePerDay)} per day.`}
        </p>
      </div>

      {data.children.length === 0 ? (
        <Card><CardContent className="p-0"><EmptyState icon={LibraryBig} message="No children linked to your account yet." /></CardContent></Card>
      ) : (
        data.children.map((child) => {
          const open = data.open.filter((l) => l.borrowerId === child.id);
          const past = data.history.filter((l) => l.borrowerId === child.id).slice(0, 10);
          return (
            <Card key={child.id}>
              <CardContent className="space-y-4 p-5">
                <div>
                  <h2 className="text-base font-semibold text-foreground">{child.name}</h2>
                  <p className="text-xs text-muted-foreground">Class {child.class}{child.section ? `-${child.section}` : ""}</p>
                </div>

                {open.length === 0 ? (
                  <p className="rounded-xl bg-muted/50 px-4 py-3 text-sm text-muted-foreground">No library books out right now.</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {open.map((l) => (
                      <li key={l._id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-medium text-foreground"><BookOpen className="h-4 w-4 text-primary" /> {l.bookTitle}</p>
                          <p className="text-xs text-muted-foreground">Borrowed {fmtDate(l.issuedAt)} · return by <strong className="text-foreground">{fmtDate(l.dueDate)}</strong></p>
                        </div>
                        <span className="flex items-center gap-1.5"><LoanStatusPill loan={l} /><FinePill loan={l} /></span>
                      </li>
                    ))}
                  </ul>
                )}

                {past.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Recently returned ({past.length})</summary>
                    <ul className="mt-2 space-y-1.5">
                      {past.map((l) => (
                        <li key={l._id} className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                          <span>{l.bookTitle} · {fmtDate(l.issuedAt)} → {fmtDate(l.returnedAt)}</span>
                          <span className="flex items-center gap-1.5"><LoanStatusPill loan={l} /><FinePill loan={l} /></span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
