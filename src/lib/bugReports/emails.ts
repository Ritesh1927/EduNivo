import { sendMail } from "@/lib/mail";
import type { IBugTicket } from "@/models/BugTicket";
import { ROLE_LABELS, categoryLabel, priorityLabel, statusLabel } from "./constants";
import { emailRows, emailSection, escapeHtml, renderEmail } from "@/lib/email/template";

// Ticket system emails, on the shared EduNivo template. Every
// user-supplied value goes through escapeHtml().

const BRAND = "#5048e5";
const PRIORITY_COLORS: Record<string, string> = { low: "#64748b", medium: "#0ea5e9", high: "#f59e0b", critical: "#ef4444" };

/** The official EduNivo support inbox: SUPPORT_EMAIL if set, else the configured sender (EMAIL_USER). */
export function supportInbox(): string | null {
  return process.env.SUPPORT_EMAIL || process.env.EMAIL_USER || null;
}

export { escapeHtml };

const nl2br = (s: string) => escapeHtml(s).replace(/\n/g, "<br>");

/** Ticket emails on the shared EduNivo template. */
function layout(opts: { preheader: string; heading: string; badge?: string; body: string; cta?: { label: string; href: string } }): string {
  return renderEmail({ ...opts, eyebrow: "Support", footerNote: "Sent by the EduNivo support ticket system." });
}

const rows = (pairs: [string, string | undefined][]) => emailRows(pairs);
const section = emailSection;

/** "Notify Super Admin instantly": sent to the support inbox on every new ticket. */
export async function sendNewTicketEmail(ticket: IBugTicket, adminLink: string): Promise<void> {
  const to = supportInbox();
  if (!to) return;
  const r = ticket.reporter;
  const c = ticket.context;
  const created = ticket.createdAt ?? new Date();
  const priorityColor = PRIORITY_COLORS[ticket.priority] || BRAND;

  const attachments = ticket.attachments
    .map(
      (a, i) =>
        `<a href="${escapeHtml(a.url)}" style="display:inline-block;margin:0 8px 8px 0;padding:8px 12px;border-radius:10px;background:#eef0ff;color:${BRAND};font-size:12px;font-weight:700;text-decoration:none">${a.kind === "video" ? "▶ Video" : "🖼 Image"} ${i + 1}: ${escapeHtml(a.name)} (${(a.bytes / 1024 / 1024).toFixed(1)} MB)</a>`,
    )
    .join("");

  const body = `
<div style="font-size:18px;font-weight:800;line-height:1.35">${escapeHtml(ticket.title)}</div>
<div style="margin:10px 0 0"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${priorityColor};color:#fff;font-size:11px;font-weight:800">${escapeHtml(priorityLabel(ticket.priority))} priority</span>
<span style="display:inline-block;margin-left:6px;padding:3px 10px;border-radius:999px;background:#eef0ff;color:${BRAND};font-size:11px;font-weight:800">${escapeHtml(categoryLabel(ticket.category))}</span></div>
<div style="margin:16px 0 0;padding:14px 16px;border-radius:12px;background:#fafaff;border:1px solid #e5e7f0;font-size:14px;line-height:1.6">${nl2br(ticket.description)}</div>
${section("Raised by")}
${rows([
    ["Raised by", ROLE_LABELS[r.role] || r.role],
    ["Name", r.name],
    ["School", r.schoolName],
    [r.role === "teacher" ? "Teacher ID" : "Student ID", r.role === "teacher" || r.role === "student" ? r.userCode : ""],
  ])}
${section("Where it happened")}
${rows([
    ["Page URL", c.pageUrl],
    ["Module / Page", [c.module, c.pageName].filter(Boolean).join(" › ")],
    ["Browser", c.browser],
    ["Operating system", c.os],
    ["Device", [c.deviceType, c.screenResolution].filter(Boolean).join(" · ")],
    ["Installed app", c.standalone ? "Yes" : "No"],
    ["Date", created.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })],
    ["Time", `${created.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} IST (reporter: ${c.timeZone || "unknown"})`],
    ["IP address", c.ipAddress],
    ["App version", c.appVersion],
  ])}
${section(`Attachments (${ticket.attachments.length})`)}
<div>${attachments}</div>`;

  await sendMail(
    to,
    `[${ticket.ticketNumber}] ${priorityLabel(ticket.priority)}: ${ticket.title}`,
    layout({
      preheader: `${r.name} (${ROLE_LABELS[r.role] || r.role}, ${r.schoolName}) reported: ${ticket.title}`,
      heading: `New bug report ${ticket.ticketNumber}`,
      badge: `${ROLE_LABELS[r.role] || r.role} · ${r.schoolName || "No school"}`,
      body,
      cta: { label: "Open ticket in Admin Panel", href: adminLink },
    }),
  );
}

/** Tells the reporter their ticket changed (status / reply / resolved / reopened). */
export async function sendReporterUpdateEmail(
  ticket: IBugTicket,
  update: { headline: string; message?: string },
  link: string,
): Promise<void> {
  const to = ticket.reporter.email;
  if (!to) return;
  const body = `
<p style="font-size:15px;margin:0 0 6px">Hi ${escapeHtml(ticket.reporter.name.split(" ")[0] || "there")},</p>
<p style="font-size:14px;line-height:1.6;margin:0 0 16px">${escapeHtml(update.headline)}</p>
${update.message ? `<div style="margin:0 0 16px;padding:14px 16px;border-radius:12px;background:#fafaff;border-left:4px solid ${BRAND};font-size:14px;line-height:1.6">${nl2br(update.message)}</div>` : ""}
${rows([
    ["Ticket", ticket.ticketNumber],
    ["Title", ticket.title],
    ["Status", statusLabel(ticket.status)],
  ])}`;
  await sendMail(
    to,
    `[${ticket.ticketNumber}] ${update.headline}`,
    layout({ preheader: update.headline, heading: update.headline, badge: statusLabel(ticket.status), body, cta: { label: "View your report", href: link } }),
  );
}

/** Notifies a team member they were @mentioned on a ticket. */
export async function sendMentionEmail(to: string, ticket: IBugTicket, byName: string, message: string, link: string): Promise<void> {
  const body = `
<p style="font-size:14px;line-height:1.6;margin:0 0 14px"><b>${escapeHtml(byName)}</b> mentioned you on <b>${escapeHtml(ticket.ticketNumber)}</b>: ${escapeHtml(ticket.title)}</p>
<div style="padding:14px 16px;border-radius:12px;background:#fafaff;border-left:4px solid ${BRAND};font-size:14px;line-height:1.6">${nl2br(message)}</div>`;
  await sendMail(
    to,
    `[${ticket.ticketNumber}] ${byName} mentioned you`,
    layout({ preheader: `${byName} mentioned you`, heading: "You were mentioned", body, cta: { label: "Open ticket", href: link } }),
  );
}
