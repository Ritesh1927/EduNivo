"use client";

import type { ReactNode } from "react";
import { getToken } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

// Client-side types mirroring the /api/library responses.

export interface LibraryCaps {
  view: boolean;
  issue: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  fines: boolean;
  rules: boolean;
}

export interface LibrarySettings {
  loanDays: number;
  maxBooksStudent: number;
  maxBooksStaff: number;
  maxBooksMember: number;
  maxRenewals: number;
  finePerDay: number;
}

export type BorrowerType = "student" | "staff" | "member";

export interface Loan {
  _id: string;
  book: string;
  copy: string;
  bookTitle: string;
  accessionNo: string;
  borrowerType: BorrowerType;
  borrowerId: string;
  borrowerName: string;
  borrowerCode: string;
  borrowerDetail: string;
  issuedAt: string;
  dueDate: string;
  returnedAt: string | null;
  status: "issued" | "returned" | "lost";
  renewCount: number;
  isOverdue: boolean;
  overdueDays: number;
  daysLeft: number | null;
  fineAmount: number;
  lostCharge: number;
  finePaid: number;
  fineWaived: number;
  fineOutstanding: number;
  fineStatus: "none" | "pending" | "paid" | "waived";
  fineSettledAt: string | null;
  fineSettledByName: string;
  accruingFine: number;
  amountDue: number;
  returnCondition: "good" | "damaged" | null;
  issuedByName: string;
  returnedByName: string;
  notes: string;
}

export interface BookRow {
  _id: string;
  title: string;
  authors: string;
  isbn: string;
  publisher: string;
  edition: string;
  publishYear: number | null;
  language: string;
  category: string;
  shelf: string;
  price: number;
  description: string;
  copies: number;
  available: number;
  issued: number;
}

export type CopyStatus = "available" | "issued" | "lost" | "damaged" | "withdrawn";

export interface CopyRow {
  _id: string;
  accessionNo: string;
  status: CopyStatus;
  note: string;
  createdAt: string;
  loan: Loan | null;
}

export interface Member {
  _id: string;
  memberCode: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  idProof: string;
  notes: string;
  isActive: boolean;
  activeLoans: number;
  createdAt: string;
}

export interface Borrower {
  id: string;
  type: BorrowerType;
  name: string;
  code: string;
  detail: string;
  activeLoans: number;
  overdueLoans: number;
  pendingFine: number;
  limit: number;
}

export interface CopySearchRow {
  _id: string;
  accessionNo: string;
  status: CopyStatus;
  book: { _id: string; title: string; authors: string; shelf: string; category: string };
}

/** fetch wrapper for /api/library/* -- any method, JSON in/out, throws the API's own message. */
export async function libApi<T>(path: string, init?: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown }): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`/api/library${path}`, {
      method: init?.method || "GET",
      headers: {
        ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new Error("Could not reach the server. Please check your connection and try again.");
  }
  const json = await res.json().catch(() => ({}) as Record<string, unknown>);
  if (!res.ok || json.success === false) throw new Error((json.message as string) || "Something went wrong.");
  return json as T;
}

export const fmtINR = (n: number) => `₹${(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const fmtDate = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** Local "YYYY-MM-DD" for a date `days` from today -- the value <input type="date"> wants. */
export function dateInputValue(daysFromToday = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const BORROWER_LABEL: Record<BorrowerType, string> = { student: "Student", staff: "Staff", member: "Outside member" };

type Tone = "success" | "warning" | "destructive" | "info" | "muted" | "primary";

const TONE_CLASSES: Record<Tone, string> = {
  success: "bg-success/10 text-success border-success/20",
  warning: "bg-warning/10 text-warning border-warning/20",
  destructive: "bg-destructive/10 text-destructive border-destructive/20",
  info: "bg-blue-500/10 text-blue-600 border-blue-500/20",
  muted: "bg-muted text-muted-foreground border-border",
  primary: "bg-primary/10 text-primary border-primary/20",
};

/** House status-pill recipe (10% fill, full-strength text, 20% border). */
export function Pill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", TONE_CLASSES[tone], className)}>
      {children}
    </span>
  );
}

/** Due-date status of an open loan, or how a closed one ended. */
export function LoanStatusPill({ loan }: { loan: Loan }) {
  if (loan.status === "lost") return <Pill tone="destructive">Lost</Pill>;
  if (loan.status === "returned") {
    return loan.returnCondition === "damaged" ? <Pill tone="warning">Returned damaged</Pill> : <Pill tone="success">Returned</Pill>;
  }
  if (loan.isOverdue) return <Pill tone="destructive">Overdue {loan.overdueDays} day{loan.overdueDays === 1 ? "" : "s"}</Pill>;
  if (loan.daysLeft === 0) return <Pill tone="warning">Due today</Pill>;
  if (loan.daysLeft !== null && loan.daysLeft <= 2) return <Pill tone="warning">Due in {loan.daysLeft} day{loan.daysLeft === 1 ? "" : "s"}</Pill>;
  return <Pill tone="info">Issued</Pill>;
}

/** Fine summary for a loan: owed (accruing/recorded), or how it was settled. */
export function FinePill({ loan }: { loan: Loan }) {
  if (loan.amountDue > 0) return <Pill tone="destructive">{fmtINR(loan.amountDue)} due</Pill>;
  if (loan.fineStatus === "paid") {
    return <Pill tone="success">{fmtINR(loan.finePaid)} paid{loan.fineWaived > 0 ? ` · ${fmtINR(loan.fineWaived)} waived` : ""}</Pill>;
  }
  if (loan.fineStatus === "waived") return <Pill tone="muted">{fmtINR(loan.fineWaived)} waived</Pill>;
  return null;
}

export const COPY_STATUS_TONE: Record<CopyStatus, Tone> = {
  available: "success",
  issued: "info",
  damaged: "warning",
  lost: "destructive",
  withdrawn: "muted",
};

export const COPY_STATUS_LABEL: Record<CopyStatus, string> = {
  available: "Available",
  issued: "Issued",
  damaged: "Damaged",
  lost: "Lost",
  withdrawn: "Withdrawn",
};
