import { NextResponse } from "next/server";
import { requireLibrary, resolveAccessionNumbers, isObjectId, jsonError, badRequest } from "@/lib/library";
import { addCopiesSchema, firstIssue } from "@/lib/librarySchemas";
import { LibraryBook } from "@/models/LibraryBook";
import { LibraryCopy } from "@/models/LibraryCopy";

// POST /api/library/books/:id/copies -- add more physical copies of a title.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireLibrary(req, "create");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Book not found.", 404);

  const parsed = addCopiesSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));

  try {
    const book = await LibraryBook.findOne({ _id: id, school: schoolId }).select("_id").lean();
    if (!book) return badRequest("Book not found.", 404);
    const numbers = await resolveAccessionNumbers(String(schoolId), parsed.data.copies, parsed.data.accessionNos);
    await LibraryCopy.insertMany(numbers.map((accessionNo) => ({ school: schoolId, book: book._id, accessionNo })));
    return NextResponse.json({ success: true, data: { accessionNos: numbers } }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Failed to add copies.");
  }
}
