import { sendMail } from "@/lib/mail";
import { supportInbox } from "@/lib/bugReports/emails";
import {
  emailCallout, emailGreeting, emailHighlight, emailP, emailQuote, emailRows, emailSection, emailSteps, escapeHtml, renderEmail, type EmailOptions,
} from "@/lib/email/template";

// Partner Program emails, on the shared EduNivo template. Every sender
// swallows its own errors: an email failing must never fail the action
// that triggered it.

const PARTNER_FOOTER = "You're receiving this because you applied to or partner with the EduNivo Partner Program.";
const ADMIN_FOOTER = "Sent to the EduNivo team inbox by the Partner Program.";

const partnerEmail = (o: Omit<EmailOptions, "eyebrow"> & { eyebrow?: string }) => renderEmail({ eyebrow: "Partner Program", footerNote: PARTNER_FOOTER, ...o });
const adminEmail = (o: Omit<EmailOptions, "eyebrow"> & { eyebrow?: string }) => renderEmail({ eyebrow: "Partner Program · Admin", footerNote: ADMIN_FOOTER, ...o });

async function safeSend(to: string | null | undefined, subject: string, html: string) {
  if (!to) return;
  try {
    await sendMail(to, subject, html);
  } catch (err) {
    console.error("[partners] email failed:", subject, err);
  }
}

const link = (href: string, text = href) => `<a href="${escapeHtml(href)}" style="color:#5048e5;font-weight:600;word-break:break-all">${escapeHtml(text)}</a>`;

export function sendApplicationReceivedEmail(to: string, data: { name: string; applicationNo: string; statusUrl: string }) {
  return safeSend(
    to,
    `We received your partner application (${data.applicationNo})`,
    partnerEmail({
      preheader: "Your EduNivo partner application is under review.",
      heading: "Thanks for applying!",
      body:
        emailGreeting(data.name) +
        emailP("We've received your application to the EduNivo Partner Program. Our team reviews every application personally, usually within <b>3 working days</b>.") +
        emailRows([["Application", data.applicationNo], ["Status", "Under review"]]) +
        emailP("We'll email you as soon as there's a decision. You can also check the status any time."),
      cta: { label: "Check application status", href: data.statusUrl },
    }),
  );
}

export function sendNewApplicationAdminEmail(data: { name: string; email: string; applicationNo: string; platform: string; followers: number; adminUrl: string }) {
  return safeSend(
    supportInbox(),
    `New partner application: ${data.name} (${data.applicationNo})`,
    adminEmail({
      preheader: `${data.name} applied to the Partner Program.`,
      heading: "New partner application",
      tone: "info",
      body:
        emailP(`<b>${escapeHtml(data.name)}</b> just applied to become an EduNivo partner.`) +
        emailRows([["Name", data.name], ["Email", data.email], ["Application", data.applicationNo], ["Main platform", data.platform], ["Followers", data.followers.toLocaleString("en-IN")]]),
      cta: { label: "Review application", href: data.adminUrl },
    }),
  );
}

/** "How to sign in" steps + security note, used by the welcome and reset emails. */
function firstLoginSteps(loginUrl: string) {
  return (
    emailSteps(
      [
        `Open the Partner Portal: ${link(loginUrl)}`,
        "Sign in with your email and the <b>temporary password</b> above.",
        "Confirm the temporary password, then choose your own new password.",
        "That's it. Use your new password from now on; the temporary one stops working.",
      ],
      "How to sign in",
    ) +
    emailCallout("warning", "Change your password on your first sign-in, and never share it. EduNivo staff will never ask for your password.", "Important")
  );
}

export function sendApprovedEmail(to: string, data: { name: string; email: string; password: string; code: string; referralUrl: string; loginUrl: string }) {
  return safeSend(
    to,
    "Welcome to the EduNivo Partner Program",
    partnerEmail({
      preheader: "You're approved! Your partner account and promo code are ready.",
      heading: "Welcome aboard, you're approved!",
      tone: "success",
      eyebrow: "Partner approved",
      body:
        emailGreeting(data.name) +
        emailP("Your partner account is live. Share your promo code with schools: they get a discount, and you earn commission on every school that joins.") +
        emailHighlight("Your promo code", data.code, { hint: "Schools enter this code, or use your referral link." }) +
        emailSection("Your sign-in details") +
        emailRows([["Login email", data.email], ["Temporary password", data.password], ["Referral link", data.referralUrl]], { mono: ["Temporary password"] }) +
        firstLoginSteps(data.loginUrl),
      cta: { label: "Open Partner Portal", href: data.loginUrl },
    }),
  );
}

export function sendRejectedEmail(to: string, data: { name: string; reason: string }) {
  return safeSend(
    to,
    "Update on your EduNivo partner application",
    partnerEmail({
      preheader: "An update on your partner application.",
      heading: "An update on your application",
      body:
        emailGreeting(data.name) +
        emailP("Thank you for your interest in the EduNivo Partner Program. After careful review, we're unable to approve your application right now.") +
        (data.reason ? emailQuote(data.reason, "Note from the EduNivo team") : "") +
        emailP("This isn't a final no: you're welcome to apply again as your audience grows. We'd love to hear from you."),
    }),
  );
}

export function sendInfoRequestEmail(to: string, data: { name: string; message: string; statusUrl: string }) {
  return safeSend(
    to,
    "More information needed for your partner application",
    partnerEmail({
      preheader: "Our team has a question about your application.",
      heading: "We need a little more information",
      tone: "info",
      body:
        emailGreeting(data.name) +
        emailP("Your application is looking good. Before we decide, our team would like a bit more detail:") +
        emailQuote(data.message, "EduNivo partner team") +
        emailP("Reply from your application page and we'll pick it up right away."),
      cta: { label: "Reply to the team", href: data.statusUrl },
    }),
  );
}

export function sendCredentialsResetEmail(to: string, data: { name: string; password: string; loginUrl: string }) {
  return safeSend(
    to,
    "Your new Partner Portal password",
    partnerEmail({
      preheader: "Your Partner Portal password was reset.",
      heading: "Your password was reset",
      tone: "warning",
      eyebrow: "Account security",
      body:
        emailGreeting(data.name) +
        emailP("An EduNivo admin reset your Partner Portal password. Your old password no longer works. Sign in with this temporary password:") +
        emailHighlight("Temporary password", data.password, { mono: true }) +
        firstLoginSteps(data.loginUrl),
      cta: { label: "Sign in to Partner Portal", href: data.loginUrl },
    }),
  );
}

export function sendPasswordChangedEmail(to: string, data: { name: string; loginUrl: string; firstTime: boolean }) {
  const when = new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return safeSend(
    to,
    data.firstTime ? "Your Partner Portal password is set" : "Your Partner Portal password was changed",
    partnerEmail({
      preheader: "Your Partner Portal password was updated.",
      heading: data.firstTime ? "Password set successfully" : "Your password was changed",
      tone: "success",
      eyebrow: "Account security",
      body:
        emailGreeting(data.name) +
        emailP(`Your Partner Portal password was ${data.firstTime ? "set" : "changed"} successfully. From now on, sign in with your new password.`) +
        emailRows([["When", `${when} IST`], ["Account", to]]) +
        emailCallout("danger", "If you didn't make this change, contact EduNivo support right away so we can secure your account.", "Didn't do this?"),
      cta: { label: "Open Partner Portal", href: data.loginUrl },
    }),
  );
}

export function sendWithdrawalUpdateEmail(to: string, data: { name: string; requestNo: string; amount: string; status: "approved" | "rejected" | "paid"; note: string; transactionRef?: string }) {
  const copy = {
    paid: { heading: `${data.amount} is on its way`, tone: "success" as const, line: "Your payout has been sent. Depending on your bank, it can take up to 24 hours to show in your account." },
    approved: { heading: "Withdrawal approved", tone: "success" as const, line: "Your withdrawal was approved and will be paid shortly. We'll email you again once it's sent." },
    rejected: { heading: "Withdrawal not approved", tone: "danger" as const, line: "Your withdrawal request wasn't approved. The full amount is back in your available balance." },
  }[data.status];
  return safeSend(
    to,
    `${data.status === "paid" ? "Payout sent" : copy.heading} · ${data.requestNo}`,
    partnerEmail({
      preheader: `${copy.heading} (${data.requestNo}).`,
      heading: copy.heading,
      tone: copy.tone,
      eyebrow: "Payouts",
      body:
        emailGreeting(data.name) +
        emailP(copy.line) +
        emailRows(
          [["Request", data.requestNo], ["Amount", data.amount], ["Status", data.status[0].toUpperCase() + data.status.slice(1)], ["Transaction reference", data.transactionRef]],
          { mono: ["Transaction reference"] },
        ) +
        (data.note ? emailQuote(data.note, "Note from EduNivo") : ""),
    }),
  );
}

export function sendRegistrationAdminEmail(data: { schoolName: string; contactName: string; email: string; phone: string; city: string; students: string; code: string }) {
  return safeSend(
    supportInbox(),
    `School registration request: ${data.schoolName}${data.code ? ` (ref ${data.code})` : ""}`,
    adminEmail({
      preheader: `${data.schoolName} wants to register.`,
      heading: "New school registration request",
      tone: "info",
      body:
        emailRows([["School", data.schoolName], ["Contact", data.contactName], ["Email", data.email], ["Phone", data.phone], ["City", data.city], ["Students", data.students], ["Partner code", data.code || "None"]]) +
        emailCallout("brand", "Register the school from the Super Admin panel using this admin email. The partner is credited automatically.", "Next step"),
    }),
  );
}

export function sendCodeRequestDecisionEmail(
  to: string,
  data: { name: string; requestNo: string; typeLabel: string; approved: boolean; code?: string; discount?: string; commission?: string; validUntil?: string; referralUrl?: string; note: string; portalUrl: string },
) {
  return safeSend(
    to,
    data.approved ? `Promo code ${data.code} approved · ${data.requestNo}` : `Promo code request ${data.requestNo} not approved`,
    partnerEmail({
      preheader: data.approved ? `Request ${data.requestNo} approved. Start sharing ${data.code}.` : `Request ${data.requestNo} was reviewed.`,
      heading: data.approved ? "Your new promo code is ready" : "Your code request wasn't approved",
      tone: data.approved ? "success" : "danger",
      eyebrow: "Promo codes",
      body: data.approved
        ? emailGreeting(data.name) +
          emailP(`Good news: your request for a <b>${escapeHtml(data.typeLabel)}</b> was approved. The code is live on your Partner Portal now.`) +
          emailHighlight("Your new code", data.code ?? "") +
          emailRows([["Schools get", data.discount], ["You earn", data.commission], ["Valid until", data.validUntil], ["Referral link", data.referralUrl], ["Request", data.requestNo]]) +
          (data.note ? emailQuote(data.note, "Note from EduNivo") : "")
        : emailGreeting(data.name) +
          emailP(`Your request for a <b>${escapeHtml(data.typeLabel)}</b> (${escapeHtml(data.requestNo)}) was reviewed and not approved this time.`) +
          emailQuote(data.note, "Reason from the EduNivo team") +
          emailP("You can send a new request from the Promo codes page of your portal at any time."),
      cta: { label: data.approved ? "Open my promo codes" : "Go to my portal", href: data.portalUrl },
    }),
  );
}
