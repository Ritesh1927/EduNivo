import mongoose, { Schema, type Document, type Model } from "mongoose";

// A borrower who is NOT a student or staff member of this school/organization
// -- a walk-in reader, an outside member, or every borrower of an
// organization that uses only the library module. Their details are captured
// right at the issue desk the first time they borrow, then reused.
export interface ILibraryMember extends Document {
  school: mongoose.Types.ObjectId;
  /** Human-readable card number, e.g. "LM-0007" -- auto-assigned. */
  memberCode: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  /** Optional free text, e.g. "Driving licence DL-0420…" -- whatever the library chooses to record. */
  idProof: string;
  notes: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const libraryMemberSchema = new Schema<ILibraryMember>(
  {
    school: { type: Schema.Types.ObjectId, ref: "Admin", required: true },
    memberCode: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: "", trim: true, lowercase: true },
    address: { type: String, default: "", trim: true },
    idProof: { type: String, default: "", trim: true },
    notes: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

libraryMemberSchema.index({ school: 1, memberCode: 1 }, { unique: true });
libraryMemberSchema.index({ school: 1, phone: 1 });

export const LibraryMember: Model<ILibraryMember> =
  mongoose.models.LibraryMember || mongoose.model<ILibraryMember>("LibraryMember", libraryMemberSchema);
