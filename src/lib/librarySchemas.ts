import { z } from "zod";

// Request-body schemas shared by the /api/library routes (route files may
// only export HTTP handlers, so these live here).

const text = (max: number) => z.string().trim().max(max);

// Field rules WITHOUT defaults -- the edit schemas are built from these so a
// field missing from a PATCH stays untouched (a .default() inside .partial()
// would otherwise fill it in and overwrite the saved value).
const bookFields = {
  title: text(300).min(1, "Title is required."),
  authors: text(300),
  isbn: text(40),
  publisher: text(200),
  edition: text(80),
  publishYear: z.number().int().min(1000).max(2100).nullable(),
  language: text(60),
  category: text(80),
  shelf: text(120),
  price: z.number().min(0).max(10_000_000),
  description: text(2000),
};

export const createBookSchema = z.object({
  title: bookFields.title,
  authors: bookFields.authors.default(""),
  isbn: bookFields.isbn.default(""),
  publisher: bookFields.publisher.default(""),
  edition: bookFields.edition.default(""),
  publishYear: bookFields.publishYear.default(null),
  language: bookFields.language.default(""),
  category: bookFields.category.default(""),
  shelf: bookFields.shelf.default(""),
  price: bookFields.price.default(0),
  description: bookFields.description.default(""),
  /** How many copies to add (ignored when accessionNos are typed in). */
  copies: z.number().int().min(1).max(200).default(1),
  accessionNos: z.array(z.string()).max(200).optional(),
});

export const updateBookSchema = z.object(bookFields).partial();

export const addCopiesSchema = z.object({
  copies: z.number().int().min(1).max(200).default(1),
  accessionNos: z.array(z.string()).max(200).optional(),
});

export const updateCopySchema = z.object({
  accessionNo: text(40).min(1).optional(),
  /** "issued" is never settable by hand -- only the issue/return flow moves a copy in or out of it. */
  status: z.enum(["available", "damaged", "lost", "withdrawn"]).optional(),
  note: text(500).optional(),
});

const memberFields = {
  name: text(120).min(1, "Name is required."),
  phone: text(20).min(6, "Enter a valid phone number."),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email.").max(160)]),
  address: text(300),
  idProof: text(160),
  notes: text(500),
};

export const createMemberSchema = z.object({
  name: memberFields.name,
  phone: memberFields.phone,
  email: memberFields.email.default(""),
  address: memberFields.address.default(""),
  idProof: memberFields.idProof.default(""),
  notes: memberFields.notes.default(""),
});

export const updateMemberSchema = z.object(memberFields).partial().extend({ isActive: z.boolean().optional() });

export const issueSchema = z.object({
  copyId: z.string().min(1, "Choose a book copy."),
  borrowerType: z.enum(["student", "staff", "member"]),
  borrowerId: z.string().min(1, "Choose who is borrowing."),
  /** "YYYY-MM-DD"; defaults to today + the loan period. */
  dueDate: z.string().optional(),
  notes: text(500).default(""),
});

const fineAction = z.enum(["collect", "waive", "later"]).default("later");

export const loanActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("return"), condition: z.enum(["good", "damaged"]).default("good"), fineAction, note: text(300).default("") }),
  z.object({ action: z.literal("renew"), dueDate: z.string().optional() }),
  z.object({ action: z.literal("lost"), charge: z.number().min(0).max(10_000_000).optional(), fineAction, note: text(300).default("") }),
  z.object({ action: z.literal("settleFine"), mode: z.enum(["paid", "waived"]), note: text(300).default("") }),
]);

// Partial: a PATCH may change just one rule (e.g. only the fine rate).
export const settingsSchema = z
  .object({
    loanDays: z.number().int().min(1).max(365),
    maxBooksStudent: z.number().int().min(1).max(50),
    maxBooksStaff: z.number().int().min(1).max(50),
    maxBooksMember: z.number().int().min(1).max(50),
    maxRenewals: z.number().int().min(0).max(20),
    finePerDay: z.number().min(0).max(10_000),
  })
  .partial();

/** First validation message, for a friendly 400. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message || "Invalid request.";
}
