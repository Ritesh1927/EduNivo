// The EduNivo email template, shared by every transactional email
// (partner program, support tickets, website leads).
//
// Email clients ignore most CSS, so this is deliberately old-school:
// tables, inline styles and system fonts. The logo is embedded as an
// inline (CID) image by sendMail(), so it shows in Gmail and Outlook
// without the "display images" prompt and also works from localhost.

export const EMAIL_LOGO_CID = "edunivo-logo";

const C = {
  brand: "#5048e5",
  brand2: "#8d61f5",
  ink: "#141733",
  body: "#41465f",
  muted: "#757a99",
  line: "#e9e9f3",
  soft: "#f8f8fc",
  page: "#f2f2f8",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace";

export type EmailTone = "brand" | "success" | "warning" | "danger" | "info";
const TONES: Record<EmailTone, { bg: string; fg: string; border: string }> = {
  brand: { bg: "#efeefe", fg: "#4338ca", border: "#dcd9fc" },
  success: { bg: "#e9f8f0", fg: "#0f7a47", border: "#c4ebd5" },
  warning: { bg: "#fff6e5", fg: "#93570a", border: "#f6dca8" },
  danger: { bg: "#fdeeed", fg: "#b42318", border: "#f7cfcb" },
  info: { bg: "#e9f4fd", fg: "#0b69a3", border: "#c7e2f7" },
};

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const nl2br = (s: string) => escapeHtml(s).replace(/\n/g, "<br>");

// ---- Building blocks (all return HTML strings) ------------------------------------

/** A paragraph. `html` is trusted markup: escape user values before passing them in. */
export const emailP = (html: string, style = "") => `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${C.body};${style}">${html}</p>`;

/** "Hi Priya," greeting line. */
export const emailGreeting = (name: string) => emailP(`Hi ${escapeHtml(name.split(" ")[0] || name || "there")},`, `color:${C.ink};font-weight:600`);

/** Small uppercase section label. */
export const emailSection = (title: string) =>
  `<div style="margin:26px 0 10px;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.muted}">${escapeHtml(title)}</div>`;

/** Label / value list in a soft card. Empty values are skipped. Values are escaped. */
export function emailRows(pairs: [string, string | null | undefined][], opts: { mono?: string[] } = {}): string {
  const rows = pairs.filter(([, v]) => v !== undefined && v !== null && v !== "");
  if (!rows.length) return "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:${C.soft};border:1px solid ${C.line};border-radius:14px;border-collapse:separate">${rows
    .map(([k, v], i) => {
      const top = i ? `border-top:1px solid ${C.line};` : "";
      const mono = opts.mono?.includes(k) ? `font-family:${MONO};font-size:15px;letter-spacing:.04em;` : "font-size:14px;";
      return `<tr><td style="${top}padding:12px 16px;width:38%;vertical-align:top;font-size:13px;color:${C.muted}">${escapeHtml(k)}</td><td style="${top}padding:12px 16px;vertical-align:top;${mono}font-weight:600;color:${C.ink};word-break:break-word">${escapeHtml(v)}</td></tr>`;
    })
    .join("")}</table>`;
}

/** One value that matters most (promo code, temporary password), shown big. */
export function emailHighlight(label: string, value: string, opts: { mono?: boolean; hint?: string } = {}): string {
  const face = opts.mono ? `font-family:${MONO};letter-spacing:.06em` : `font-family:${FONT};letter-spacing:.14em`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td align="center" style="padding:20px 16px;background:#f7f6ff;border:1.5px dashed #c9c4fa;border-radius:16px">
<div style="font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${C.muted}">${escapeHtml(label)}</div>
<div style="margin-top:8px;font-size:24px;line-height:1.3;font-weight:800;color:${C.brand};${face};word-break:break-all">${escapeHtml(value)}</div>
${opts.hint ? `<div style="margin-top:6px;font-size:12.5px;color:${C.muted}">${escapeHtml(opts.hint)}</div>` : ""}
</td></tr></table>`;
}

/** Tinted note box. `html` is trusted markup. */
export function emailCallout(tone: EmailTone, html: string, title?: string): string {
  const t = TONES[tone];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td style="padding:14px 16px;background:${t.bg};border:1px solid ${t.border};border-radius:12px;font-size:14px;line-height:1.6;color:${C.body}">
${title ? `<div style="margin:0 0 4px;font-weight:700;color:${t.fg}">${escapeHtml(title)}</div>` : ""}${html}</td></tr></table>`;
}

/** A message someone wrote (reply, reason, mention). Escaped, line breaks kept. */
export function emailQuote(text: string, by?: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td style="padding:14px 18px;background:${C.soft};border-left:3px solid ${C.brand};border-radius:4px 12px 12px 4px;font-size:14.5px;line-height:1.65;color:${C.ink}">
${nl2br(text)}${by ? `<div style="margin-top:8px;font-size:12.5px;color:${C.muted}">${escapeHtml(by)}</div>` : ""}</td></tr></table>`;
}

/** Numbered steps. Items are trusted markup. */
export function emailSteps(items: string[], title?: string): string {
  return `${title ? emailSection(title) : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${items
    .map(
      (html, i) =>
        `<tr><td style="width:36px;padding:0 0 12px;vertical-align:top"><div style="width:26px;height:26px;border-radius:13px;background:${TONES.brand.bg};color:${TONES.brand.fg};font-size:12.5px;font-weight:800;line-height:26px;text-align:center">${i + 1}</div></td><td style="padding:3px 0 12px;font-size:14.5px;line-height:1.55;color:${C.body}">${html}</td></tr>`,
    )
    .join("")}</table>`;
}

/** Small pill, e.g. a status. */
export function emailPill(text: string, tone: EmailTone = "brand"): string {
  const t = TONES[tone];
  return `<span style="display:inline-block;padding:4px 11px;border-radius:999px;background:${t.bg};color:${t.fg};font-size:11.5px;font-weight:700;letter-spacing:.02em">${escapeHtml(text)}</span>`;
}

/** Bulletproof button (works in Outlook too). */
export function emailButton(label: string, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 0"><tr><td style="border-radius:12px;background:${C.brand};background-image:linear-gradient(135deg,${C.brand},${C.brand2})">
<a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:15px;font-weight:700;line-height:1;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(label)}&nbsp;&nbsp;&rarr;</a>
</td></tr></table>`;
}

// ---- Page --------------------------------------------------------------------------

export interface EmailOptions {
  /** Inbox preview text (hidden in the body). */
  preheader: string;
  /** Small label above the heading, e.g. "Partner Program". */
  eyebrow: string;
  heading: string;
  /** Colour of the eyebrow pill; signals the email's mood at a glance. */
  tone?: EmailTone;
  /** Optional second pill next to the eyebrow (e.g. a status). */
  badge?: string;
  /** Body markup, built from the helpers above. */
  body: string;
  cta?: { label: string; href: string };
  /** Why the reader got this email. */
  footerNote?: string;
}

function supportAddress(): string | null {
  return process.env.SUPPORT_EMAIL || process.env.EMAIL_USER || null;
}

export function renderEmail(o: EmailOptions): string {
  const tone = TONES[o.tone ?? "brand"];
  const support = supportAddress();
  const year = new Date().getFullYear();
  const pill = (text: string, t: { bg: string; fg: string }) =>
    `<span style="display:inline-block;margin:0 6px 6px 0;padding:5px 12px;border-radius:999px;background:${t.bg};color:${t.fg};font-size:11px;font-weight:700;letter-spacing:.09em;text-transform:uppercase">${escapeHtml(text)}</span>`;

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="x-ua-compatible" content="ie=edge">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${escapeHtml(o.heading)}</title>
<style>
  body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
  a{color:${C.brand}}
  @media (max-width:620px){
    .en-pad{padding-left:24px!important;padding-right:24px!important}
    .en-h1{font-size:23px!important}
    .en-outer{padding:24px 10px 32px!important}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.ink}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(o.preheader)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" class="en-outer" style="padding:40px 16px 44px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">

<!-- Logo -->
<tr><td style="padding:0 6px 24px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle"><img src="cid:${EMAIL_LOGO_CID}" width="46" height="46" alt="EduNivo" style="display:block;width:46px;height:46px;border:0;outline:none;border-radius:13px"></td>
<td style="padding-left:12px;vertical-align:middle">
<div style="font-family:${FONT};font-size:22px;line-height:1;font-weight:800;letter-spacing:-.02em;color:${C.ink}">EduNivo</div>
<div style="margin-top:6px;font-family:${FONT};font-size:10px;line-height:1;font-weight:700;letter-spacing:.3em;color:#6a6fa8">SCHOOL ERP</div>
</td>
</tr></table>
</td></tr>

<!-- Card -->
<tr><td style="background:#ffffff;border:1px solid ${C.line};border-radius:22px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="height:5px;line-height:5px;font-size:0;background:${C.brand};background-image:linear-gradient(90deg,${C.brand},${C.brand2});border-radius:22px 22px 0 0">&nbsp;</td></tr>
<tr><td class="en-pad" style="padding:34px 44px 4px">
${pill(o.eyebrow, tone)}${o.badge ? pill(o.badge, TONES.brand) : ""}
<h1 class="en-h1" style="margin:12px 0 0;font-family:${FONT};font-size:27px;line-height:1.25;font-weight:800;letter-spacing:-.02em;color:${C.ink}">${escapeHtml(o.heading)}</h1>
</td></tr>
<tr><td class="en-pad" style="padding:20px 44px 38px;font-family:${FONT};font-size:15px;line-height:1.65;color:${C.body}">
${o.body}
${o.cta ? `${emailButton(o.cta.label, o.cta.href)}
<p style="margin:18px 0 0;font-size:12.5px;line-height:1.6;color:${C.muted}">Button not working? Copy this link into your browser:<br><a href="${escapeHtml(o.cta.href)}" style="color:${C.brand};word-break:break-all">${escapeHtml(o.cta.href)}</a></p>` : ""}
</td></tr>
</table>
</td></tr>

<!-- Footer -->
<tr><td align="center" style="padding:28px 20px 0;font-family:${FONT};font-size:12.5px;line-height:1.7;color:${C.muted}">
${o.footerNote ? `${escapeHtml(o.footerNote)}<br>` : ""}${support ? `Need help? Write to <a href="mailto:${escapeHtml(support)}" style="color:${C.brand};text-decoration:none;font-weight:600">${escapeHtml(support)}</a><br>` : ""}
<span style="color:#a3a6c2">&copy; ${year} EduNivo &middot; School ERP &middot; This is an automated message, please don&#39;t reply directly.</span>
</td></tr>

</table>
</td></tr></table>
</body></html>`;
}
