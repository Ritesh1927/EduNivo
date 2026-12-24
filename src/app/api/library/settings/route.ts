import { NextResponse } from "next/server";
import { requireLibrary, getLibrarySettings, jsonError, badRequest } from "@/lib/library";
import { settingsSchema, firstIssue } from "@/lib/librarySchemas";
import { Admin } from "@/models/Admin";

// GET /api/library/settings -- the library's rules (loan period, limits, fine).
export async function GET(req: Request) {
  const gate = await requireLibrary(req, "view");
  if ("error" in gate) return gate.error;
  try {
    return NextResponse.json({ success: true, data: await getLibrarySettings(gate.schoolId) });
  } catch (err) {
    return jsonError(err, "Failed to load library rules.");
  }
}

// PATCH /api/library/settings -- change them. Applies to new issues and
// renewals from now on; a changed fine rate also applies to days still to
// come on books already out.
export async function PATCH(req: Request) {
  const gate = await requireLibrary(req, "rules");
  if ("error" in gate) return gate.error;

  const parsed = settingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));

  try {
    const set = Object.fromEntries(
      Object.entries(parsed.data)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [`settings.library.${k}`, v]),
    );
    if (Object.keys(set).length > 0) await Admin.updateOne({ _id: gate.schoolId }, { $set: set });
    return NextResponse.json({ success: true, data: await getLibrarySettings(gate.schoolId) });
  } catch (err) {
    return jsonError(err, "Failed to save library rules.");
  }
}
