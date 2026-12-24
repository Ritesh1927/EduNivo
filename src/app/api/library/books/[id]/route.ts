import { NextResponse } from "next/server";
import { requireLibrary, getLibrarySettings, serializeLoan, isObjectId, jsonError, badRequest } from "@/lib/library";
import { updateBookSchema, firstIssue } from "@/lib/librarySchemas";
import { LibraryBook } from "@/models/LibraryBook";
import { LibraryCopy } from "@/models/LibraryCopy";
import { LibraryLoan } from "@/models/LibraryLoan";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/library/books/:id -- one title with every copy (and who has it
// right now) plus its recent lending history.
export async function GET(req: Request, { params }: Ctx) {
  const gate = await requireLibrary(req, "view");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Book not found.", 404);

  try {
    const book = await LibraryBook.findOne({ _id: id, school: schoolId }).lean();
    if (!book) return badRequest("Book not found.", 404);

    const settings = await getLibrarySettings(schoolId);
    const now = new Date();
    const [copies, history] = await Promise.all([
      LibraryCopy.find({ school: schoolId, book: book._id }).sort({ accessionNo: 1 }).lean(),
      LibraryLoan.find({ school: schoolId, book: book._id }).sort({ issuedAt: -1 }).limit(30).lean(),
    ]);
    const openLoans = history.filter((l) => l.status === "issued");
    // An open loan older than the 30 most recent could exist on a busy
    // title -- fetch any copy's open loan we haven't already got.
    const missing = copies.filter((c) => c.status === "issued" && !openLoans.some((l) => String(l.copy) === String(c._id)));
    if (missing.length > 0) {
      openLoans.push(...(await LibraryLoan.find({ school: schoolId, status: "issued", copy: { $in: missing.map((c) => c._id) } }).lean()));
    }

    return NextResponse.json({
      success: true,
      data: {
        book: { ...book, _id: String(book._id) },
        copies: copies.map((c) => {
          const loan = openLoans.find((l) => String(l.copy) === String(c._id));
          return {
            _id: String(c._id),
            accessionNo: c.accessionNo,
            status: c.status,
            note: c.note,
            createdAt: c.createdAt,
            loan: loan ? serializeLoan(loan, settings, now) : null,
          };
        }),
        history: history.map((l) => serializeLoan(l, settings, now)),
      },
    });
  } catch (err) {
    return jsonError(err, "Failed to load the book.");
  }
}

// PATCH /api/library/books/:id -- edit the title's details.
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireLibrary(req, "edit");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Book not found.", 404);

  const parsed = updateBookSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));
  const update: Record<string, unknown> = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  if (update.category === "") update.category = "General";

  try {
    const book = await LibraryBook.findOneAndUpdate({ _id: id, school: schoolId }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
    if (!book) return badRequest("Book not found.", 404);
    // Keep the readable title on open loans in step with a corrected title.
    if (typeof update.title === "string") {
      await LibraryLoan.updateMany({ school: schoolId, book: book._id, status: "issued" }, { $set: { bookTitle: update.title } });
    }
    return NextResponse.json({ success: true, data: { ...book, _id: String(book._id) } });
  } catch (err) {
    return jsonError(err, "Failed to update the book.");
  }
}

// DELETE /api/library/books/:id -- remove a title and all its copies. Refused
// while any copy is out on loan; past loans keep their own snapshot of the
// title, so lending history stays readable.
export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requireLibrary(req, "delete");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Book not found.", 404);

  try {
    const book = await LibraryBook.findOne({ _id: id, school: schoolId }).select("_id title").lean();
    if (!book) return badRequest("Book not found.", 404);
    const issued = await LibraryCopy.countDocuments({ school: schoolId, book: book._id, status: "issued" });
    if (issued > 0) {
      return badRequest(`${issued} ${issued === 1 ? "copy is" : "copies are"} still issued. Get ${issued === 1 ? "it" : "them"} returned (or mark lost) first.`, 409);
    }
    await LibraryCopy.deleteMany({ school: schoolId, book: book._id });
    await LibraryBook.deleteOne({ _id: book._id });
    return NextResponse.json({ success: true, message: `"${book.title}" removed.` });
  } catch (err) {
    return jsonError(err, "Failed to delete the book.");
  }
}
