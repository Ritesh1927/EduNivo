import { NextResponse } from "next/server";
import { requireLibrary, isObjectId, jsonError, badRequest } from "@/lib/library";
import { updateMemberSchema, firstIssue } from "@/lib/librarySchemas";
import { LibraryMember } from "@/models/LibraryMember";
import { LibraryLoan } from "@/models/LibraryLoan";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/library/members/:id -- edit details, or deactivate/reactivate.
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireLibrary(req, "edit");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Member not found.", 404);

  const parsed = updateMemberSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));
  const update = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));

  try {
    if (update.isActive === false) {
      const open = await LibraryLoan.countDocuments({ school: schoolId, borrowerType: "member", borrowerId: id, status: "issued" });
      if (open > 0) return badRequest(`This member still has ${open} book${open === 1 ? "" : "s"} out. Get them returned first.`, 409);
    }
    const member = await LibraryMember.findOneAndUpdate({ _id: id, school: schoolId }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
    if (!member) return badRequest("Member not found.", 404);
    // Keep the readable name/phone on their open loans current.
    if (typeof update.name === "string" || typeof update.phone === "string") {
      await LibraryLoan.updateMany(
        { school: schoolId, borrowerType: "member", borrowerId: member._id, status: "issued" },
        { $set: { borrowerName: member.name, borrowerDetail: member.phone } },
      );
    }
    return NextResponse.json({ success: true, data: { ...member, _id: String(member._id) } });
  } catch (err) {
    return jsonError(err, "Failed to update the member.");
  }
}

// DELETE /api/library/members/:id -- only for a member who never borrowed
// (e.g. added by mistake); anyone with lending history is deactivated instead
// so that history keeps pointing at a real record.
export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requireLibrary(req, "delete");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Member not found.", 404);

  try {
    const member = await LibraryMember.findOne({ _id: id, school: schoolId }).select("_id name").lean();
    if (!member) return badRequest("Member not found.", 404);
    if (await LibraryLoan.exists({ school: schoolId, borrowerType: "member", borrowerId: member._id })) {
      return badRequest("This member has borrowing history, so they can't be deleted. Deactivate them instead.", 409);
    }
    await LibraryMember.deleteOne({ _id: member._id });
    return NextResponse.json({ success: true, message: `${member.name} removed.` });
  } catch (err) {
    return jsonError(err, "Failed to delete the member.");
  }
}
