import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { escapeRegex } from "@/lib/helpers";
import { requireLibrary, normalizeAccessionNo, jsonError } from "@/lib/library";
import { COPY_STATUSES, type CopyStatus } from "@/models/LibraryCopy";
import { LibraryBook } from "@/models/LibraryBook";
import { LibraryCopy } from "@/models/LibraryCopy";

// GET /api/library/copies?q=&status= -- find physical copies by accession
// number (exact or starting with) or by their book's title/author/ISBN. Used
// by the issue desk to pick the exact copy being handed over.
export async function GET(req: Request) {
  const gate = await requireLibrary(req, "view");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;

  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const statusParam = url.searchParams.get("status") || "";
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 30));
    if (!q) return NextResponse.json({ success: true, data: [] });

    const acc = normalizeAccessionNo(q);
    const books = await LibraryBook.find({
      school: schoolId,
      $or: [{ title: new RegExp(escapeRegex(q), "i") }, { authors: new RegExp(escapeRegex(q), "i") }, { isbn: new RegExp(escapeRegex(q), "i") }],
    })
      .select("_id")
      .limit(50)
      .lean();

    const filter: Record<string, unknown> = {
      school: schoolId,
      $or: [{ accessionNo: new RegExp(`^${escapeRegex(acc)}`) }, { book: { $in: books.map((b) => b._id) } }],
    };
    if ((COPY_STATUSES as readonly string[]).includes(statusParam)) filter.status = statusParam as CopyStatus;

    const copies = await LibraryCopy.find(filter)
      .populate<{ book: { _id: mongoose.Types.ObjectId; title: string; authors: string; shelf: string; category: string } }>(
        "book",
        "title authors shelf category",
      )
      .limit(limit * 3)
      .lean();

    // Exact accession match first, then by title, then accession number.
    const rows = copies
      .filter((c) => c.book)
      .sort((a, b) => {
        const ax = a.accessionNo === acc ? 0 : 1;
        const bx = b.accessionNo === acc ? 0 : 1;
        if (ax !== bx) return ax - bx;
        return a.book.title.localeCompare(b.book.title) || a.accessionNo.localeCompare(b.accessionNo);
      })
      .slice(0, limit)
      .map((c) => ({
        _id: String(c._id),
        accessionNo: c.accessionNo,
        status: c.status,
        book: { _id: String(c.book._id), title: c.book.title, authors: c.book.authors, shelf: c.book.shelf, category: c.book.category },
      }));

    return NextResponse.json({ success: true, data: rows });
  } catch (err) {
    return jsonError(err, "Failed to search copies.");
  }
}
