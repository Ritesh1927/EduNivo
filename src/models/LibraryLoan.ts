import mongoose, { Schema, type Document, type Model } from "mongoose";

export const BORROWER_TYPES = ["student", "staff", "member"] as const;
export type BorrowerType = (typeof BORROWER_TYPES)[number];

export const LOAN_STATUSES = ["issued", "returned", "lost"] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const FINE_STATUSES = ["none", "pending", "paid", "waived"] as const;
export type FineStatus = (typeof FINE_STATUSES)[number];

interface IActorSnapshot {
  id: string;
  role: string;
  name: string;
}

// One lending of one physical copy to one borrower. Book title, accession
// number and borrower details are snapshotted at issue time, so the history
// stays readable even after a book, copy, student or member is later
// edited or removed.
export interface ILibraryLoan extends Document {
  school: mongoose.Types.ObjectId;
  copy: mongoose.Types.ObjectId;
  book: mongoose.Types.ObjectId;
  bookTitle: string;
  accessionNo: string;
  /** student -> Student, staff -> Teacher (teaching or non-teaching), member -> LibraryMember. */
  borrowerType: BorrowerType;
  borrowerId: mongoose.Types.ObjectId;
  borrowerName: string;
  /** Student ID / staff ID / member card number. */
  borrowerCode: string;
  /** e.g. "Class 5-A · Roll 12", "Librarian", or the member's phone. */
  borrowerDetail: string;
  issuedAt: Date;
  dueDate: Date;
  returnedAt: Date | null;
  status: LoanStatus;
  renewCount: number;
  /** Overdue fine fixed so far (at renewal and at return/loss). */
  fineAmount: number;
  /** Replacement charge when the copy was lost. */
  lostCharge: number;
  /** Collected so far against fineAmount + lostCharge. */
  finePaid: number;
  /** Let off so far against fineAmount + lostCharge. */
  fineWaived: number;
  /**
   * Derived from the four amounts above (see settleFineStatus in
   * src/lib/library.ts) and stored only so it can be queried/indexed:
   * pending = something still owed; paid/waived = fully settled.
   */
  fineStatus: FineStatus;
  fineSettledAt: Date | null;
  fineSettledBy: IActorSnapshot | null;
  returnCondition: "good" | "damaged" | null;
  issuedBy: IActorSnapshot;
  returnedBy: IActorSnapshot | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const actorSchema = new Schema<IActorSnapshot>(
  { id: { type: String, default: "" }, role: { type: String, default: "" }, name: { type: String, default: "" } },
  { _id: false },
);

const libraryLoanSchema = new Schema<ILibraryLoan>(
  {
    school: { type: Schema.Types.ObjectId, ref: "Admin", required: true },
    copy: { type: Schema.Types.ObjectId, ref: "LibraryCopy", required: true },
    book: { type: Schema.Types.ObjectId, ref: "LibraryBook", required: true },
    bookTitle: { type: String, default: "" },
    accessionNo: { type: String, default: "" },
    borrowerType: { type: String, enum: BORROWER_TYPES, required: true },
    borrowerId: { type: Schema.Types.ObjectId, required: true },
    borrowerName: { type: String, default: "" },
    borrowerCode: { type: String, default: "" },
    borrowerDetail: { type: String, default: "" },
    issuedAt: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    returnedAt: { type: Date, default: null },
    status: { type: String, enum: LOAN_STATUSES, default: "issued" },
    renewCount: { type: Number, default: 0 },
    fineAmount: { type: Number, default: 0, min: 0 },
    lostCharge: { type: Number, default: 0, min: 0 },
    finePaid: { type: Number, default: 0, min: 0 },
    fineWaived: { type: Number, default: 0, min: 0 },
    fineStatus: { type: String, enum: FINE_STATUSES, default: "none" },
    fineSettledAt: { type: Date, default: null },
    fineSettledBy: { type: actorSchema, default: null },
    // "good" | "damaged" | null -- validated by the return route.
    returnCondition: { type: String, default: null },
    issuedBy: { type: actorSchema, required: true },
    returnedBy: { type: actorSchema, default: null },
    notes: { type: String, default: "" },
  },
  { timestamps: true },
);

libraryLoanSchema.index({ school: 1, status: 1, dueDate: 1 });
libraryLoanSchema.index({ school: 1, borrowerType: 1, borrowerId: 1, status: 1 });
libraryLoanSchema.index({ school: 1, fineStatus: 1 });
// Database-level guarantee on top of the routes' atomic copy-status flip: a
// copy can have at most one open loan at a time.
libraryLoanSchema.index({ copy: 1 }, { unique: true, partialFilterExpression: { status: "issued" } });

export const LibraryLoan: Model<ILibraryLoan> =
  mongoose.models.LibraryLoan || mongoose.model<ILibraryLoan>("LibraryLoan", libraryLoanSchema);
