import mongoose, { Schema, type Document, type Model } from "mongoose";

export const COPY_STATUSES = ["available", "issued", "lost", "damaged", "withdrawn"] as const;
export type CopyStatus = (typeof COPY_STATUSES)[number];

// One physical copy of a LibraryBook. `status` is the copy's live state:
// "issued" is only ever set/cleared by the loan routes (atomically, so the
// same copy can never be lent twice); the others are shelf states a
// librarian sets by hand.
export interface ILibraryCopy extends Document {
  school: mongoose.Types.ObjectId;
  book: mongoose.Types.ObjectId;
  /** The number stamped/barcoded on the copy -- unique within a school, stored upper-case. */
  accessionNo: string;
  status: CopyStatus;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const libraryCopySchema = new Schema<ILibraryCopy>(
  {
    school: { type: Schema.Types.ObjectId, ref: "Admin", required: true },
    book: { type: Schema.Types.ObjectId, ref: "LibraryBook", required: true },
    accessionNo: { type: String, required: true, trim: true, uppercase: true },
    status: { type: String, enum: COPY_STATUSES, default: "available" },
    note: { type: String, default: "" },
  },
  { timestamps: true },
);

libraryCopySchema.index({ school: 1, accessionNo: 1 }, { unique: true });
libraryCopySchema.index({ school: 1, book: 1, status: 1 });

export const LibraryCopy: Model<ILibraryCopy> =
  mongoose.models.LibraryCopy || mongoose.model<ILibraryCopy>("LibraryCopy", libraryCopySchema);
