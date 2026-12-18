import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { escapeRegex } from "@/lib/helpers";
import { requireLibrary, resolveAccessionNumbers, normalizeAccessionNo, jsonError, badRequest } from "@/lib/library";
import { createBookSchema, firstIssue } from "@/lib/librarySchemas";
import { LibraryBook } from "@/models/LibraryBook";
import { LibraryCopy } from "@/models/LibraryCopy";

// GET /api/library/books?q=&category=&page=&limit= -- the catalog, one row
// per title with live copy counts. `q` matches title/author/ISBN/publisher,
// or an exact accession number (so scanning a copy's barcode finds its book).
export async function GET(req: Request) {
  const gate = await requireLibrary(req, "view");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;

  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const category = (url.searchParams.get("category") || "").trim();
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 20));

    const filter: Record<string, unknown> = { school: schoolId };
    if (category) filter.category = category;
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      const byAccession = await LibraryCopy.find({ school: schoolId, accessionNo: normalizeAccessionNo(q) }).select("book").lean();
      filter.$or = [
        { title: rx },
        { authors: rx },
        { isbn: rx },
        { publisher: rx },
        ...(byAccession.length > 0 ? [{ _id: { $in: byAccession.map((c) => c.book) } }] : []),
      ];
    }

    const [total, books, categories] = await Promise.all([
      LibraryBook.countDocuments(filter),
      LibraryBook.find(filter).sort({ title: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      LibraryBook.distinct("category", { school: schoolId }),
    ]);

    const counts = await LibraryCopy.aggregate<{ _id: { book: mongoose.Types.ObjectId; status: string }; n: number }>([
      { $match: { school: schoolId, book: { $in: books.map((b) => b._id) } } },
      { $group: { _id: { book: "$book", status: "$status" }, n: { $sum: 1 } } },
    ]);
    const countFor = (bookId: unknown) => {
      const rows = counts.filter((c) => String(c._id.book) === String(bookId));
      const get = (s: string) => rows.find((r) => r._id.status === s)?.n || 0;
      return { copies: rows.reduce((sum, r) => sum + r.n, 0), available: get("available"), issued: get("issued") };
    };

    return NextResponse.json({
      success: true,
      data: {
        books: books.map((b) => ({ ...b, _id: String(b._id), ...countFor(b._id) })),
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
        categories: (categories as string[]).filter(Boolean).sort((a, b) => a.localeCompare(b)),
      },
    });
  } catch (err) {
    return jsonError(err, "Failed to load books.");
  }
}

// POST /api/library/books -- add a title together with its first copies.
export async function POST(req: Request) {
  const gate = await requireLibrary(req, "create");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;

  const parsed = createBookSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));
  const { copies, accessionNos, ...fields } = parsed.data;

  try {
    const numbers = await resolveAccessionNumbers(String(schoolId), copies, accessionNos);
    const book = await LibraryBook.create({ ...fields, category: fields.category || "General", school: schoolId });
    try {
      await LibraryCopy.insertMany(numbers.map((accessionNo) => ({ school: schoolId, book: book._id, accessionNo })));
    } catch (err) {
      // Don't leave a title with no copies behind if the copies failed
      // (e.g. another desk took one of the numbers a moment earlier).
      await LibraryCopy.deleteMany({ book: book._id });
      await LibraryBook.deleteOne({ _id: book._id });
      throw err;
    }
    return NextResponse.json({ success: true, data: { _id: String(book._id), accessionNos: numbers } }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Failed to add the book.");
  }
}
