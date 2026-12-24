import mongoose, { Schema, type Document, type Model } from "mongoose";

// One catalog entry (a title). The physical books a library actually lends
// are LibraryCopy documents -- each with its own accession number -- so two
// copies of the same title can be tracked, issued and lost independently.
export interface ILibraryBook extends Document {
  school: mongoose.Types.ObjectId;
  title: string;
  authors: string;
  isbn: string;
  publisher: string;
  edition: string;
  publishYear: number | null;
  language: string;
  category: string;
  /** Where it lives on the shelves, e.g. "Rack 3 / Shelf B". */
  shelf: string;
  /** Price of one copy -- the default charge suggested when a copy is lost. */
  price: number;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const libraryBookSchema = new Schema<ILibraryBook>(
  {
    school: { type: Schema.Types.ObjectId, ref: "Admin", required: true },
    title: { type: String, required: true, trim: true },
    authors: { type: String, default: "", trim: true },
    isbn: { type: String, default: "", trim: true },
    publisher: { type: String, default: "", trim: true },
    edition: { type: String, default: "", trim: true },
    publishYear: { type: Number, default: null },
    language: { type: String, default: "", trim: true },
    category: { type: String, default: "General", trim: true },
    shelf: { type: String, default: "", trim: true },
    price: { type: Number, default: 0, min: 0 },
    description: { type: String, default: "" },
  },
  { timestamps: true },
);

libraryBookSchema.index({ school: 1, title: 1 });
libraryBookSchema.index({ school: 1, category: 1 });

export const LibraryBook: Model<ILibraryBook> =
  mongoose.models.LibraryBook || mongoose.model<ILibraryBook>("LibraryBook", libraryBookSchema);
