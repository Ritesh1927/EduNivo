import { NextResponse } from "next/server";
import { escapeRegex } from "@/lib/helpers";
import { requireLibrary, nextMemberCode, jsonError, badRequest } from "@/lib/library";
import { createMemberSchema, firstIssue } from "@/lib/librarySchemas";
import { LibraryMember } from "@/models/LibraryMember";
import { LibraryLoan } from "@/models/LibraryLoan";

// GET /api/library/members?q=&status=active|inactive|all&page= -- outside
// borrowers (people who are not this school's students or staff).
export async function GET(req: Request) {
  const gate = await requireLibrary(req, "view");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;

  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const status = url.searchParams.get("status") || "active";
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 20));

    const filter: Record<string, unknown> = { school: schoolId };
    if (status === "active") filter.isActive = true;
    else if (status === "inactive") filter.isActive = false;
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ name: rx }, { phone: rx }, { memberCode: rx }, { email: rx }];
    }

    const [total, members] = await Promise.all([
      LibraryMember.countDocuments(filter),
      LibraryMember.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ]);
    const open = await LibraryLoan.aggregate<{ _id: unknown; n: number }>([
      { $match: { school: schoolId, borrowerType: "member", status: "issued", borrowerId: { $in: members.map((m) => m._id) } } },
      { $group: { _id: "$borrowerId", n: { $sum: 1 } } },
    ]);

    return NextResponse.json({
      success: true,
      data: {
        members: members.map((m) => ({
          ...m,
          _id: String(m._id),
          activeLoans: open.find((o) => String(o._id) === String(m._id))?.n || 0,
        })),
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return jsonError(err, "Failed to load members.");
  }
}

// POST /api/library/members -- register an outside borrower. Allowed for
// anyone who can add library records OR issue books, since the desk captures
// a new person's details right when they first borrow.
export async function POST(req: Request) {
  const gate = await requireLibrary(req, ["create", "issue"]);
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;

  const parsed = createMemberSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));

  try {
    const memberCode = await nextMemberCode(String(schoolId));
    const member = await LibraryMember.create({ ...parsed.data, school: schoolId, memberCode });
    return NextResponse.json({ success: true, data: { ...member.toObject(), _id: String(member._id), activeLoans: 0 } }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Failed to add the member.");
  }
}
