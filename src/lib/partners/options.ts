// Choice lists for the public partner forms. Plain constants with no
// server imports, so client components can use them directly.

export const AUDIENCE_TYPES = ["School owners & principals", "Teachers & educators", "Parents", "Students", "EdTech professionals", "General audience"] as const;
export const PROMOTION_METHODS = ["Short videos / Reels", "Long-form videos", "Posts & stories", "Blog / website", "Newsletter / email", "Webinars / events", "Direct school network"] as const;
export const EXPERIENCE_LEVELS = ["Less than 1 year", "1–3 years", "3–5 years", "5+ years"] as const;
export const STUDENT_RANGES = ["Under 300", "300 – 1,000", "1,000 – 3,000", "3,000+"] as const;
export const PLATFORM_OPTIONS = [
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "facebook", label: "Facebook" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "website", label: "Website / Blog" },
  { value: "other", label: "Other" },
] as const;

export const UPI_RE = /^[\w.-]{2,256}@[a-zA-Z][a-zA-Z0-9.]{1,63}$/;
export const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
export const GST_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[\dA-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z\d]{6}$/;
export const PHONE_RE = /^\+?[\d\s-]{7,18}$/;
export const INDIAN_MOBILE_RE = /^(\+?91[\s-]?)?[6-9]\d{9}$/;

// Kinds of extra promo code a partner can request from the portal.
// The Super Admin still sets the final discount and commission.
export const CODE_REQUEST_TYPES = ["channel", "event", "seasonal", "group", "vanity", "other"] as const;
export type CodeRequestType = (typeof CODE_REQUEST_TYPES)[number];
export const CODE_REQUEST_LABELS: Record<CodeRequestType, { label: string; description: string }> = {
  channel: { label: "Platform code", description: "A separate code for one platform, so you can see which channel brings schools." },
  event: { label: "Event / webinar", description: "For a webinar, workshop, conference or school visit." },
  seasonal: { label: "Limited-time offer", description: "An admission-season or festive offer with an end date." },
  group: { label: "School group", description: "For a trust or chain that runs several schools." },
  vanity: { label: "Custom code", description: "A short, memorable code of your choice, like PRIYA50." },
  other: { label: "Something else", description: "Tell us what you need and we'll set it up." },
};
export const CODE_REQUEST_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
