import { sendMail } from "@/lib/mail";
import { supportInbox } from "@/lib/bugReports/emails";
import { emailCallout, emailGreeting, emailP, emailRows, emailSection, escapeHtml, renderEmail } from "@/lib/email/template";
import { formatMoney } from "./options";

// Subscription emails on the shared EduNivo template. Every sender swallows
// its own errors: an email failing must never fail the purchase or change
// that triggered it.

const FOOTER = "You're receiving this because you manage your school's EduNivo subscription.";

async function safeSend(to: string | null | undefined, subject: string, html: string) {
  if (!to) return;
  try {
    await sendMail(to, subject, html);
  } catch (err) {
    console.error("[subscriptions] email failed:", subject, err);
  }
}

const fmtDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "No end date";

export function sendAddonActivatedEmail(
  to: string,
  data: { name: string; schoolName: string; orderNo: string; invoiceNo: string; total: number; items: { name: string; until: Date | null }[]; url: string },
) {
  return safeSend(
    to,
    `Add-ons activated for ${data.schoolName} (${data.orderNo})`,
    renderEmail({
      eyebrow: "Subscription",
      preheader: "Your payment was received and your new features are live.",
      heading: "Your new features are live",
      tone: "success",
      body:
        emailGreeting(data.name) +
        emailP("Thank you. We received your payment and switched on the following features for your school:") +
        emailRows(data.items.map((i) => [i.name, `Active until ${fmtDate(i.until)}`] as [string, string])) +
        emailSection("Payment") +
        emailRows([["Order", data.orderNo], ["Invoice", data.invoiceNo], ["Amount paid", formatMoney(data.total, { decimals: true })]], { mono: ["Order", "Invoice"] }) +
        emailP("Your team may need to refresh the page to see the new modules."),
      cta: { label: "View my subscription", href: data.url },
      footerNote: FOOTER,
    }),
  );
}

export function sendAdminOrderEmail(data: { schoolName: string; orderNo: string; total: number; items: string[]; status: string; url: string }) {
  return safeSend(
    supportInbox(),
    `Add-on order ${data.status}: ${data.schoolName} (${data.orderNo})`,
    renderEmail({
      eyebrow: "Subscriptions · Admin",
      preheader: `${data.schoolName} · ${formatMoney(data.total)}`,
      heading: data.status === "activated" ? "Add-on purchase activated" : "New add-on order",
      tone: data.status === "activated" ? "success" : "info",
      body:
        emailP(`<b>${escapeHtml(data.schoolName)}</b> ${data.status === "activated" ? "paid for and activated" : "placed an order for"} the following add-ons.`) +
        emailRows([["Order", data.orderNo], ["Features", data.items.join(", ")], ["Total", formatMoney(data.total, { decimals: true })]], { mono: ["Order"] }),
      cta: { label: "Open order", href: data.url },
      footerNote: "Sent to the EduNivo team inbox by Subscription Management.",
    }),
  );
}

export function sendSubscriptionChangedEmail(
  to: string,
  data: { name: string; schoolName: string; packageName: string; price: number; cycle: string; renewalDate: Date; paymentStatus: string; invoiceNo?: string; url: string; renewed?: boolean },
) {
  return safeSend(
    to,
    data.renewed ? `Your ${data.packageName} plan has been renewed` : `Your EduNivo plan: ${data.packageName}`,
    renderEmail({
      eyebrow: "Subscription",
      preheader: `${data.packageName} · renews ${fmtDate(data.renewalDate)}`,
      heading: data.renewed ? "Plan renewed" : "Your plan has been updated",
      tone: "brand",
      body:
        emailGreeting(data.name) +
        emailP(data.renewed ? `Your subscription for <b>${escapeHtml(data.schoolName)}</b> has been renewed.` : `Your school <b>${escapeHtml(data.schoolName)}</b> is now on the <b>${escapeHtml(data.packageName)}</b> plan.`) +
        emailRows([
          ["Plan", data.packageName],
          ["Price", `${formatMoney(data.price)} · ${data.cycle}`],
          ["Renews on", fmtDate(data.renewalDate)],
          ["Payment", data.paymentStatus === "paid" ? "Paid" : "Due"],
          ...(data.invoiceNo ? ([["Invoice", data.invoiceNo]] as [string, string][]) : []),
        ]) +
        (data.paymentStatus !== "paid" ? emailCallout("warning", "You can pay the invoice online from <b>My Subscription</b> in your dashboard.", "Payment due") : ""),
      cta: { label: "View my subscription", href: data.url },
      footerNote: FOOTER,
    }),
  );
}
