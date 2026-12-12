import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { requirePartner, signPartnerToken } from "@/lib/partners/auth";
import { fail, handleError, ok, siteOrigin } from "@/lib/partners/http";
import { sendPasswordChangedEmail } from "@/lib/partners/emails";
import { changePasswordSchema } from "@/lib/partners/validation";

// POST /api/partners/me/password -- verify the current (or emailed temporary) password and set a new one.
// The only portal route open to a partner still on a temporary password.
// Signs out other sessions, returns a fresh token and emails a confirmation.
export async function POST(req: Request) {
  const gate = await requirePartner(req, { allowPendingPasswordChange: true });
  if ("error" in gate) return gate.error;
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(await req.json().catch(() => null));
    const me = await PartnerInfluencer.findById(gate.influencer._id).select("+password");
    const firstTime = !!me?.mustChangePassword;
    if (!me || !(await me.comparePassword(currentPassword))) {
      return fail(firstTime ? "That temporary password doesn't match the one in your email." : "Your current password is incorrect.", 400);
    }
    if (currentPassword === newPassword) return fail("Choose a password different from the current one.");
    me.password = newPassword;
    me.mustChangePassword = false;
    me.tokenVersion += 1;
    await me.save();
    await sendPasswordChangedEmail(me.email, { name: me.name, loginUrl: `${siteOrigin(req)}/partner/login`, firstTime });
    return ok({ message: firstTime ? "Password set. Welcome to the Partner Portal!" : "Password changed.", data: { token: signPartnerToken(me) } });
  } catch (err) {
    return handleError(err, "Couldn't change your password.");
  }
}
