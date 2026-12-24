import { NextResponse } from "next/server";
import { requireLibrary, normalizeAccessionNo, isObjectId, jsonError, badRequest } from "@/lib/library";
import { updateCopySchema, firstIssue } from "@/lib/librarySchemas";
import { LibraryCopy } from "@/models/LibraryCopy";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/library/copies/:id -- shelf housekeeping on one copy: fix its
// accession number, or mark it damaged / lost / withdrawn / back to
// available. A copy that is out on loan can't be changed here -- return it
// (or mark the loan lost) through the desk instead.
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireLibrary(req, "edit");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Copy not found.", 404);

  const parsed = updateCopySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));

  try {
    const copy = await LibraryCopy.findOne({ _id: id, school: schoolId });
    if (!copy) return badRequest("Copy not found.", 404);
    if (copy.status === "issued" && (parsed.data.status || parsed.data.accessionNo)) {
      return badRequest("This copy is out on loan. Return it first.", 409);
    }
    if (parsed.data.accessionNo !== undefined) {
      const next = normalizeAccessionNo(parsed.data.accessionNo);
      if (next !== copy.accessionNo && (await LibraryCopy.exists({ school: schoolId, accessionNo: next }))) {
        return badRequest(`Accession number ${next} is already used by another copy.`, 409);
      }
      copy.accessionNo = next;
    }
    if (parsed.data.status) copy.status = parsed.data.status;
    if (parsed.data.note !== undefined) copy.note = parsed.data.note;
    await copy.save();
    return NextResponse.json({ success: true, data: { _id: String(copy._id), accessionNo: copy.accessionNo, status: copy.status, note: copy.note } });
  } catch (err) {
    return jsonError(err, "Failed to update the copy.");
  }
}

// DELETE /api/library/copies/:id -- remove one copy (e.g. entered by mistake).
export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requireLibrary(req, "delete");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Copy not found.", 404);

  try {
    const copy = await LibraryCopy.findOne({ _id: id, school: schoolId }).select("status accessionNo").lean();
    if (!copy) return badRequest("Copy not found.", 404);
    if (copy.status === "issued") return badRequest("This copy is out on loan. Return it first.", 409);
    await LibraryCopy.deleteOne({ _id: copy._id });
    return NextResponse.json({ success: true, message: `Copy ${copy.accessionNo} removed.` });
  } catch (err) {
    return jsonError(err, "Failed to delete the copy.");
  }
}
