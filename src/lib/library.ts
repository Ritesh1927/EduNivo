import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { getAuthUser } from "@/lib/auth-server";
import type { TokenPayload } from "@/lib/helpers";
import { Admin } from "@/models/Admin";
import { Teacher } from "@/models/Teacher";
import { Student } from "@/models/Student";
// Side-effect import so .populate("staffRole"/"powerRole") resolves even
// when a library route is bundled on its own (see auth-server.ts).
import "@/models/Role";
import type { IRole } from "@/models/Role";
import { TicketCounter } from "@/models/TicketCounter";
import { LibraryCopy } from "@/models/LibraryCopy";
import { LibraryMember } from "@/models/LibraryMember";
import type { BorrowerType, ILibraryLoan } from "@/models/LibraryLoan";

// ---------------------------------------------------------------------------
// Access
// ---------------------------------------------------------------------------

/**
 * What the current user may do in the library. Three kinds of people can
 * run it, each through the permission system they already have:
 *  - schooladmin: everything;
 *  - non-teaching staff (e.g. a Librarian role): the "library" section of
 *    their Role -- open/view, create, edit, delete + the issueReturn,
 *    manageFines and manageRules extras;
 *  - teaching staff: the library powers of their Teacher Power Role
 *    (libraryView/Issue/Manage/Fines/Rules -- not stage-scoped).
 */
export interface LibraryCaps {
  view: boolean;
  issue: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  fines: boolean;
  rules: boolean;
}
export type LibraryNeed = keyof LibraryCaps;

export const NO_LIBRARY_CAPS: LibraryCaps = {
  view: false, issue: false, create: false, edit: false, delete: false, fines: false, rules: false,
};
const ALL_LIBRARY_CAPS: LibraryCaps = {
  view: true, issue: true, create: true, edit: true, delete: true, fines: true, rules: true,
};

/** Who performed an action -- snapshotted onto loans. */
export interface LibraryActor {
  id: string;
  role: string;
  name: string;
}

type PopulatedStaff = {
  name: string;
  isActive: boolean;
  staffType: "teaching" | "non-teaching";
  staffRole: Pick<IRole, "sections"> | null;
  powerRole: Pick<IRole, "roleType" | "teacherPowers"> | null;
};

/** Caller must have already called connectDB(). */
export async function getLibraryAccess(auth: TokenPayload): Promise<{ caps: LibraryCaps; actor: LibraryActor }> {
  if (auth.role === "schooladmin") {
    const admin = await Admin.findById(auth.id).select("name").lean();
    return { caps: { ...ALL_LIBRARY_CAPS }, actor: { id: auth.id, role: auth.role, name: admin?.name || "School Admin" } };
  }
  if (auth.role !== "teacher") return { caps: { ...NO_LIBRARY_CAPS }, actor: { id: auth.id, role: auth.role, name: "" } };

  const teacher = await Teacher.findById(auth.id)
    .select("name isActive staffType staffRole powerRole")
    .populate("staffRole", "sections")
    .populate("powerRole", "roleType teacherPowers")
    .lean<PopulatedStaff>();
  const actor: LibraryActor = { id: auth.id, role: auth.role, name: teacher?.name || "Staff" };
  if (!teacher || teacher.isActive === false) return { caps: { ...NO_LIBRARY_CAPS }, actor };

  if (teacher.staffType === "non-teaching") {
    const section = teacher.staffRole?.sections?.library;
    if (!section?.open) return { caps: { ...NO_LIBRARY_CAPS }, actor };
    return {
      caps: {
        view: true,
        create: section.create === true,
        edit: section.edit === true,
        delete: section.delete === true,
        issue: section.extras?.issueReturn === true,
        fines: section.extras?.manageFines === true,
        rules: section.extras?.manageRules === true,
      },
      actor,
    };
  }

  const p = teacher.powerRole?.roleType === "teaching" ? teacher.powerRole.teacherPowers : null;
  if (!p) return { caps: { ...NO_LIBRARY_CAPS }, actor };
  const view = !!(p.libraryView || p.libraryIssue || p.libraryManage || p.libraryFines || p.libraryRules);
  return {
    caps: {
      view,
      issue: p.libraryIssue === true,
      create: p.libraryManage === true,
      edit: p.libraryManage === true,
      delete: p.libraryManage === true,
      fines: p.libraryFines === true,
      rules: p.libraryRules === true,
    },
    actor,
  };
}

type LibraryGate =
  | { auth: TokenPayload; caps: LibraryCaps; actor: LibraryActor; schoolId: mongoose.Types.ObjectId }
  | { error: NextResponse };

/**
 * Gate for every staff-side /api/library route. `need` is one capability or
 * a list where ANY one is enough (e.g. registering a walk-in borrower is
 * allowed with either "create" or "issue").
 */
export async function requireLibrary(req: Request, need: LibraryNeed | LibraryNeed[]): Promise<LibraryGate> {
  const auth = getAuthUser(req);
  if (!auth) return { error: NextResponse.json({ success: false, message: "Unauthorized." }, { status: 401 }) };
  await connectDB();
  const { caps, actor } = await getLibraryAccess(auth);
  const needs = Array.isArray(need) ? need : [need];
  if (!needs.some((n) => caps[n])) {
    return {
      error: NextResponse.json(
        { success: false, message: caps.view ? "You don't have permission to do this in the library." : "You don't have access to the library." },
        { status: 403 },
      ),
    };
  }
  return { auth, caps, actor, schoolId: new mongoose.Types.ObjectId(auth.schoolId) };
}

/** A user-fixable problem with the request -- surfaced as a 400 with its own message. */
export class LibraryInputError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function jsonError(err: unknown, fallback: string, status = 500) {
  if (err instanceof LibraryInputError) {
    return NextResponse.json({ success: false, message: err.message }, { status: err.status });
  }
  // Unique-index race (two desks saving the same accession number/member
  // card at the same moment) -- a conflict, not a server fault.
  if (err && typeof err === "object" && (err as { code?: number }).code === 11000) {
    return NextResponse.json({ success: false, message: "That number is already in use. Please refresh and try again." }, { status: 409 });
  }
  return NextResponse.json({ success: false, message: err instanceof Error ? err.message : fallback }, { status });
}

export function badRequest(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

export function isObjectId(id: unknown): id is string {
  return typeof id === "string" && mongoose.Types.ObjectId.isValid(id) && /^[0-9a-fA-F]{24}$/.test(id);
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export interface LibrarySettings {
  loanDays: number;
  maxBooksStudent: number;
  maxBooksStaff: number;
  maxBooksMember: number;
  maxRenewals: number;
  /** 0 = no overdue fines. */
  finePerDay: number;
}

export const DEFAULT_LIBRARY_SETTINGS: LibrarySettings = {
  loanDays: 14,
  maxBooksStudent: 2,
  maxBooksStaff: 5,
  maxBooksMember: 2,
  maxRenewals: 2,
  finePerDay: 0,
};

/** Caller must have already called connectDB(). */
export async function getLibrarySettings(schoolId: string | mongoose.Types.ObjectId): Promise<LibrarySettings> {
  const admin = await Admin.findById(schoolId).select("settings.library").lean();
  const saved = (admin?.settings?.library || {}) as Partial<LibrarySettings>;
  const out = { ...DEFAULT_LIBRARY_SETTINGS };
  for (const key of Object.keys(out) as (keyof LibrarySettings)[]) {
    if (typeof saved[key] === "number" && Number.isFinite(saved[key])) out[key] = saved[key] as number;
  }
  return out;
}

export function maxBooksFor(settings: LibrarySettings, type: BorrowerType): number {
  return type === "student" ? settings.maxBooksStudent : type === "staff" ? settings.maxBooksStaff : settings.maxBooksMember;
}

// ---------------------------------------------------------------------------
// Dates & fines -- calendar days are counted in India time, so a book due
// "20 Dec" is overdue from 21 Dec 00:00 IST regardless of the server's zone.
// ---------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 330 * 60 * 1000;

function istDayNumber(d: Date): number {
  return Math.floor((d.getTime() + IST_OFFSET_MS) / DAY_MS);
}

/** The last millisecond of an IST calendar day, given as a day number. */
function endOfIstDay(dayNumber: number): Date {
  return new Date((dayNumber + 1) * DAY_MS - IST_OFFSET_MS - 1);
}

/** Due date `days` calendar days after `from` (end of that IST day). */
export function dueDateAfter(days: number, from: Date = new Date()): Date {
  return endOfIstDay(istDayNumber(from) + days);
}

/**
 * First millisecond of today (IST). Due dates are stored as the LAST
 * millisecond of their day, so `dueDate < startOfToday()` means overdue.
 */
export function startOfToday(now: Date = new Date()): Date {
  return new Date(endOfIstDay(istDayNumber(now) - 1).getTime() + 1);
}

/** "YYYY-MM-DD" (a date picked in the UI) -> end of that IST day, or null if malformed. */
export function dueDateFromInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const utcMidnight = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(utcMidnight)) return null;
  return endOfIstDay(Math.floor(utcMidnight / DAY_MS));
}

/** Whole calendar days a loan is past its due date as of `at` (0 if not overdue). */
export function overdueDays(dueDate: Date, at: Date = new Date()): number {
  return Math.max(0, istDayNumber(at) - istDayNumber(dueDate));
}

/** Days from today until `date` (negative once it has passed). */
export function daysFromToday(date: Date, at: Date = new Date()): number {
  return istDayNumber(date) - istDayNumber(at);
}

export function accruedFine(dueDate: Date, settings: LibrarySettings, at: Date = new Date()): number {
  return overdueDays(dueDate, at) * Math.max(0, settings.finePerDay);
}

type FineAmounts = { fineAmount?: number; lostCharge?: number; finePaid?: number; fineWaived?: number };

/** What is still owed on a loan's recorded fine + lost-book charge. */
export function outstandingFine(l: FineAmounts): number {
  return Math.max(0, (l.fineAmount || 0) + (l.lostCharge || 0) - (l.finePaid || 0) - (l.fineWaived || 0));
}

/** The stored fineStatus that matches a loan's amounts. */
export function settleFineStatus(l: FineAmounts): "none" | "pending" | "paid" | "waived" {
  if (outstandingFine(l) > 0) return "pending";
  if ((l.fineAmount || 0) + (l.lostCharge || 0) <= 0) return "none";
  return (l.finePaid || 0) > 0 ? "paid" : "waived";
}

type LoanLike = Pick<
  ILibraryLoan,
  | "bookTitle" | "accessionNo" | "borrowerType" | "borrowerName" | "borrowerCode" | "borrowerDetail"
  | "issuedAt" | "dueDate" | "returnedAt" | "status" | "renewCount" | "fineAmount" | "lostCharge" | "finePaid" | "fineWaived"
  | "fineStatus" | "fineSettledAt" | "returnCondition" | "notes"
> & {
  _id: unknown;
  book: unknown;
  copy: unknown;
  borrowerId: unknown;
  issuedBy?: { name?: string } | null;
  returnedBy?: { name?: string } | null;
  fineSettledBy?: { name?: string } | null;
};

/** API shape of a loan, with the live overdue/fine figures worked out. */
export function serializeLoan(loan: LoanLike, settings: LibrarySettings, now: Date = new Date()) {
  const active = loan.status === "issued";
  const lateDays = active ? overdueDays(loan.dueDate, now) : 0;
  const accruing = active ? accruedFine(loan.dueDate, settings, now) : 0;
  const outstanding = outstandingFine(loan);
  return {
    _id: String(loan._id),
    book: String(loan.book),
    copy: String(loan.copy),
    bookTitle: loan.bookTitle,
    accessionNo: loan.accessionNo,
    borrowerType: loan.borrowerType,
    borrowerId: String(loan.borrowerId),
    borrowerName: loan.borrowerName,
    borrowerCode: loan.borrowerCode,
    borrowerDetail: loan.borrowerDetail,
    issuedAt: loan.issuedAt,
    dueDate: loan.dueDate,
    returnedAt: loan.returnedAt,
    status: loan.status,
    renewCount: loan.renewCount || 0,
    isOverdue: active && lateDays > 0,
    overdueDays: lateDays,
    daysLeft: active ? daysFromToday(loan.dueDate, now) : null,
    fineAmount: loan.fineAmount || 0,
    lostCharge: loan.lostCharge || 0,
    finePaid: loan.finePaid || 0,
    fineWaived: loan.fineWaived || 0,
    /** Recorded but not yet paid or waived. */
    fineOutstanding: outstanding,
    fineStatus: loan.fineStatus,
    fineSettledAt: loan.fineSettledAt,
    fineSettledByName: loan.fineSettledBy?.name || "",
    /** Fine building up on a still-open overdue loan (not yet recorded). */
    accruingFine: accruing,
    /** What the borrower owes right now: recorded-but-unsettled + still accruing. */
    amountDue: outstanding + accruing,
    returnCondition: loan.returnCondition,
    issuedByName: loan.issuedBy?.name || "",
    returnedByName: loan.returnedBy?.name || "",
    notes: loan.notes || "",
  };
}
export type SerializedLoan = ReturnType<typeof serializeLoan>;

// ---------------------------------------------------------------------------
// Numbering
// ---------------------------------------------------------------------------

async function nextSeq(key: string): Promise<number> {
  const counter = await TicketCounter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  return counter.seq;
}

export function normalizeAccessionNo(value: string): string {
  return value.trim().toUpperCase();
}

/**
 * `count` fresh accession numbers ("00001", "00002", ...) for a school,
 * skipping any number a librarian already typed in by hand.
 */
export async function nextAccessionNumbers(schoolId: string, count: number): Promise<string[]> {
  const out: string[] = [];
  let guard = 0;
  while (out.length < count && guard < count + 500) {
    guard++;
    const candidate = String(await nextSeq(`LIBACC-${schoolId}`)).padStart(5, "0");
    if (out.includes(candidate)) continue;
    if (await LibraryCopy.exists({ school: schoolId, accessionNo: candidate })) continue;
    out.push(candidate);
  }
  if (out.length < count) throw new Error("Could not generate accession numbers. Please try again.");
  return out;
}

/**
 * Accession numbers for `count` new copies: the librarian's own numbers if
 * they typed any (then their list decides how many copies are added), else
 * auto-generated ones. Rejects duplicates within the list or already used.
 */
export async function resolveAccessionNumbers(schoolId: string, count: number, manual?: string[]): Promise<string[]> {
  const typed = (manual || []).map(normalizeAccessionNo).filter(Boolean);
  if (typed.length === 0) return nextAccessionNumbers(schoolId, count);

  const seen = new Set<string>();
  const repeated = typed.filter((n) => (seen.has(n) ? true : (seen.add(n), false)));
  if (repeated.length > 0) throw new LibraryInputError(`Accession number repeated: ${[...new Set(repeated)].join(", ")}`);
  if (typed.some((n) => n.length > 40)) throw new LibraryInputError("Accession numbers can be at most 40 characters.");

  const taken = await LibraryCopy.find({ school: schoolId, accessionNo: { $in: typed } }).select("accessionNo").lean();
  if (taken.length > 0) {
    throw new LibraryInputError(`Already used by another copy: ${taken.map((t) => t.accessionNo).join(", ")}`, 409);
  }
  return typed;
}

export async function nextMemberCode(schoolId: string): Promise<string> {
  for (let i = 0; i < 500; i++) {
    const candidate = `LM-${String(await nextSeq(`LIBMEM-${schoolId}`)).padStart(4, "0")}`;
    if (!(await LibraryMember.exists({ school: schoolId, memberCode: candidate }))) return candidate;
  }
  throw new Error("Could not generate a member number. Please try again.");
}

// ---------------------------------------------------------------------------
// Borrowers
// ---------------------------------------------------------------------------

export interface ResolvedBorrower {
  id: string;
  type: BorrowerType;
  name: string;
  code: string;
  detail: string;
  active: boolean;
}

export function studentDetail(s: { class?: string; section?: string; rollNumber?: string }): string {
  const cls = s.class ? `Class ${s.class}${s.section ? `-${s.section}` : ""}` : "";
  return [cls, s.rollNumber ? `Roll ${s.rollNumber}` : ""].filter(Boolean).join(" · ");
}

export function staffDetail(t: { designation?: string; department?: string; staffType?: string }): string {
  return t.designation || t.department || (t.staffType === "non-teaching" ? "Non-teaching staff" : "Teacher");
}

/** Looks a borrower up within the school. Caller must have already called connectDB(). */
export async function resolveBorrower(schoolId: string, type: BorrowerType, id: string): Promise<ResolvedBorrower | null> {
  if (!isObjectId(id)) return null;
  if (type === "student") {
    const s = await Student.findOne({ _id: id, school: schoolId })
      .select("name studentId class section rollNumber isActive isGraduated")
      .lean();
    if (!s) return null;
    return { id, type, name: s.name, code: s.studentId || "", detail: studentDetail(s), active: s.isActive !== false && !s.isGraduated };
  }
  if (type === "staff") {
    const t = await Teacher.findOne({ _id: id, school: schoolId }).select("name teacherId designation department staffType isActive").lean();
    if (!t) return null;
    return { id, type, name: t.name, code: t.teacherId || "", detail: staffDetail(t), active: t.isActive !== false };
  }
  const m = await LibraryMember.findOne({ _id: id, school: schoolId }).select("name memberCode phone isActive").lean();
  if (!m) return null;
  return { id, type, name: m.name, code: m.memberCode, detail: m.phone, active: m.isActive !== false };
}
