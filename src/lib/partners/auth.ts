import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { PartnerInfluencer, type IPartnerInfluencer } from "@/models/partners/PartnerInfluencer";

// Partner Portal sessions. Signed with a key DERIVED from (but never equal
// to) JWT_SECRET, so a partner token fails verification on every existing
// ERP route (lib/helpers.verifyToken) and in proxy.ts -- partners can
// never reach school or Super Admin APIs, even by accident.

interface PartnerTokenPayload {
  sub: string;
  ver: number;
  aud: "edunivo-partner";
}

function partnerSecret(): string {
  if (process.env.PARTNER_JWT_SECRET) return process.env.PARTNER_JWT_SECRET;
  const base = process.env.JWT_SECRET;
  if (!base) throw new Error("JWT_SECRET is not set. Add it to .env.local");
  return `${base}::edunivo-partner-portal`;
}

export function signPartnerToken(influencer: Pick<IPartnerInfluencer, "_id" | "tokenVersion">): string {
  const payload: PartnerTokenPayload = { sub: String(influencer._id), ver: influencer.tokenVersion || 0, aud: "edunivo-partner" };
  return jwt.sign(payload, partnerSecret(), { expiresIn: "7d" });
}

type PartnerAuthResult = { influencer: IPartnerInfluencer } | { error: NextResponse };

const unauthorized = (message = "Please sign in to the Partner Portal.") =>
  ({ error: NextResponse.json({ success: false, message }, { status: 401 }) }) as const;

/** Error code the Partner Portal uses to send a partner to /partner/set-password. */
export const PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";

/**
 * Every /api/partners/me/* route starts here. Confirms the token AND that the
 * account is still active with the same token version, so deactivating a
 * partner or resetting their password logs them out on the next request.
 * A partner still on their emailed temporary password gets 403
 * PASSWORD_CHANGE_REQUIRED everywhere except the set-password route.
 */
export async function requirePartner(req: Request, opts: { allowPendingPasswordChange?: boolean } = {}): Promise<PartnerAuthResult> {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return unauthorized();
  let payload: PartnerTokenPayload;
  try {
    payload = jwt.verify(header.slice(7).trim(), partnerSecret(), { audience: "edunivo-partner" }) as PartnerTokenPayload;
  } catch {
    return unauthorized("Your session has expired. Please sign in again.");
  }
  await connectDB();
  const influencer = await PartnerInfluencer.findById(payload.sub);
  if (!influencer || (influencer.tokenVersion || 0) !== payload.ver) return unauthorized("Your session has expired. Please sign in again.");
  if (influencer.status !== "active") return unauthorized("Your partner account is inactive. Contact EduNivo support.");
  // Still on the emailed temporary password: nothing but setting a new one is allowed.
  if (influencer.mustChangePassword && !opts.allowPendingPasswordChange) {
    return { error: NextResponse.json({ success: false, code: PASSWORD_CHANGE_REQUIRED, message: "Set your own password to continue." }, { status: 403 }) };
  }
  return { influencer };
}
