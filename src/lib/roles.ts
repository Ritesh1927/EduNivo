import type { ISectionPermission, ITeacherPowers } from "@/models/Role";
import { STAGE_KEYS } from "@/lib/classStage";

export type SectionAction = "open" | "view" | "create" | "edit" | "delete";
export const SECTION_ACTIONS: SectionAction[] = ["open", "view", "create", "edit", "delete"];

export interface RoleSectionConfig {
  key: string;
  label: string;
  /** Which of the 5 standard actions this section actually supports -- e.g. Leaderboard only has "open". */
  actions: SectionAction[];
  extras?: { key: string; label: string }[];
}

// Every sidebar section a Role can be granted, except the 4 admin-exclusive
// ones (Roles & Permissions, User Master, Login Activity, Settings) -- those
// never appear here, so no role, however permissive, can ever reach them.
// Extras are only added where the codebase already models a genuinely
// distinct, more-sensitive capability (canEnterMarks, canManageFees, etc.),
// not invented ones.
export const ROLE_SECTIONS: RoleSectionConfig[] = [
  { key: "students", label: "Students", actions: ["open", "view", "create", "edit", "delete"] },
  { key: "staff", label: "Staff", actions: ["open", "view", "create", "edit", "delete"] },
  { key: "parents", label: "Parents", actions: ["open", "view", "create", "edit", "delete"] },
  { key: "classes", label: "Classes", actions: ["open", "view", "create", "edit", "delete"] },
  { key: "subjectClass", label: "Subject & Class", actions: ["open", "view", "create", "edit", "delete"] },
  {
    key: "attendance",
    label: "Attendance",
    actions: ["open", "view", "create", "edit", "delete"],
    extras: [{ key: "editPastAttendance", label: "Edit past attendance" }],
  },
  {
    key: "exams",
    label: "Exams",
    actions: ["open", "view", "create", "edit", "delete"],
    extras: [
      { key: "enterMarks", label: "Enter marks" },
      { key: "publishResults", label: "Publish results" },
    ],
  },
  { key: "homework", label: "Homework", actions: ["open", "view", "create", "edit", "delete"] },
  {
    key: "timetable",
    label: "Timetable",
    actions: ["open", "view", "create", "edit", "delete"],
    extras: [{ key: "managePeriods", label: "Manage periods" }],
  },
  { key: "studyMaterials", label: "Study Materials", actions: ["open", "view", "create", "edit", "delete"] },
  {
    key: "fees",
    label: "Fees",
    actions: ["open", "view", "create", "edit", "delete"],
    extras: [
      { key: "collectPayment", label: "Collect payment" },
      { key: "manageFeeStructure", label: "Manage fee structure" },
      { key: "viewPastYears", label: "View past educational years' fee data" },
    ],
  },
  {
    key: "library",
    label: "Library",
    actions: ["open", "view", "create", "edit", "delete"],
    extras: [
      { key: "issueReturn", label: "Issue & return books" },
      { key: "manageFines", label: "Collect & waive fines" },
      { key: "manageRules", label: "Change library rules" },
    ],
  },
  { key: "notices", label: "Notices", actions: ["open", "view", "create", "edit", "delete"] },
  { key: "communication", label: "Communication", actions: ["open"] },
  { key: "reports", label: "Reports", actions: ["open", "view"], extras: [{ key: "exportData", label: "Export data" }] },
  { key: "leaderboard", label: "Leaderboard", actions: ["open"] },
  { key: "aiAssistant", label: "AI Assistant", actions: ["open"] },
];

export const ROLE_SECTION_KEYS: string[] = ROLE_SECTIONS.map((s) => s.key);

export const EMPTY_SECTION_PERMISSION: ISectionPermission = {
  open: false,
  view: false,
  create: false,
  edit: false,
  delete: false,
  extras: {},
};

export function buildEmptySections(): Record<string, ISectionPermission> {
  const sections: Record<string, ISectionPermission> = {};
  for (const s of ROLE_SECTIONS) sections[s.key] = { ...EMPTY_SECTION_PERMISSION, extras: {} };
  return sections;
}

/**
 * Strips/validates an arbitrary client-supplied `sections` object down to
 * only known keys/actions/extras, so a role can never be saved with a
 * section this app doesn't know about (incl. the 4 admin-exclusive ones,
 * which simply aren't in ROLE_SECTIONS and so can never survive this pass).
 */
export function sanitizeSections(input: unknown): Record<string, ISectionPermission> {
  const raw = (input && typeof input === "object" ? (input as Record<string, unknown>) : {}) as Record<string, unknown>;
  const sections: Record<string, ISectionPermission> = {};
  for (const section of ROLE_SECTIONS) {
    const src = (raw[section.key] && typeof raw[section.key] === "object" ? raw[section.key] : {}) as Record<string, unknown>;
    const out: ISectionPermission = { ...EMPTY_SECTION_PERMISSION, extras: {} };
    for (const action of section.actions) out[action] = src[action] === true;
    // A deeper action without "open" is meaningless -- open is implied.
    if (out.view || out.create || out.edit || out.delete) out.open = true;
    if (section.extras) {
      const srcExtras = (src.extras && typeof src.extras === "object" ? src.extras : {}) as Record<string, unknown>;
      for (const extra of section.extras) out.extras[extra.key] = srcExtras[extra.key] === true;
    }
    sections[section.key] = out;
  }
  return sections;
}

/** Section keys where `open` is true -- what the sidebar needs. */
export function openSectionKeys(sections: Record<string, ISectionPermission> | null | undefined): string[] {
  if (!sections) return [];
  return ROLE_SECTIONS.filter((s) => sections[s.key]?.open === true).map((s) => s.key);
}

// Teacher Power Roles -- a parallel, much smaller concept to ROLE_SECTIONS
// above: a fixed set of 10 extra capabilities a genuine teacher doesn't have
// by default, all gated by one shared stage scope (not per-power), additive
// on top of their existing class-teacher/subject-teacher ownership and
// built-in Teacher.permissions flags -- never replacing either.
export type TeacherLibraryPowerKey = "libraryView" | "libraryIssue" | "libraryManage" | "libraryFines" | "libraryRules";
/** The stage-scoped powers only -- library powers are deliberately separate (see TEACHER_LIBRARY_POWERS). */
export type TeacherPowerKey = Exclude<keyof ITeacherPowers, "scope" | TeacherLibraryPowerKey>;

export const TEACHER_POWERS: { key: TeacherPowerKey; label: string }[] = [
  { key: "timetableEdit", label: "Edit timetable beyond own class" },
  { key: "attendanceMark", label: "Mark attendance beyond own class" },
  { key: "attendanceEditPast", label: "Edit past (already-saved) attendance" },
  { key: "examCreate", label: "Create tests & exam terms" },
  { key: "marksEnter", label: "Enter marks beyond own subject" },
  { key: "resultsPublish", label: "Publish results" },
  { key: "studentsCreate", label: "Add & delete students" },
  { key: "studentsEdit", label: "Edit student details" },
  { key: "viewPastYears", label: "View past-year attendance & exam data" },
  { key: "studentsPromote", label: "Promote students of their scoped classes to the next class" },
];

export const EMPTY_TEACHER_POWERS: ITeacherPowers = {
  scope: [],
  timetableEdit: false,
  attendanceMark: false,
  attendanceEditPast: false,
  examCreate: false,
  marksEnter: false,
  resultsPublish: false,
  studentsEdit: false,
  studentsCreate: false,
  viewPastYears: false,
  studentsPromote: false,
  libraryView: false,
  libraryIssue: false,
  libraryManage: false,
  libraryFines: false,
  libraryRules: false,
};

// Library powers for a teacher put in charge of (or helping at) the school
// library. Unlike TEACHER_POWERS above these are NOT limited by the stage
// scope -- the library is one school-wide desk, not something per class --
// so they work even on a role with no stage ticked. Any of the deeper ones
// implies libraryView (same rule as a section's "open").
export const TEACHER_LIBRARY_POWERS: { key: TeacherLibraryPowerKey; label: string }[] = [
  { key: "libraryView", label: "Open the library (view books, loans & members)" },
  { key: "libraryIssue", label: "Issue, return & renew books" },
  { key: "libraryManage", label: "Add, edit & remove books and members" },
  { key: "libraryFines", label: "Collect & waive library fines" },
  { key: "libraryRules", label: "Change library rules (loan days, limits, fine)" },
];

export function buildEmptyTeacherPowers(): ITeacherPowers {
  return { ...EMPTY_TEACHER_POWERS, scope: [] };
}

/**
 * Strips/validates an arbitrary client-supplied `teacherPowers` object:
 * scope is filtered down to known stage keys, and -- mirroring
 * sanitizeSections' "a deeper action without open is meaningless" rule --
 * every stage-scoped power boolean is forced false if scope ends up empty,
 * since a power with nothing to apply to is meaningless. Library powers are
 * kept regardless of scope (they aren't per-class).
 */
export function sanitizeTeacherPowers(input: unknown): ITeacherPowers {
  const raw = (input && typeof input === "object" ? (input as Record<string, unknown>) : {}) as Record<string, unknown>;
  const rawScope = Array.isArray(raw.scope) ? raw.scope : [];
  const scope = rawScope.filter((s): s is string => typeof s === "string" && (STAGE_KEYS as readonly string[]).includes(s));
  const out: ITeacherPowers = { ...buildEmptyTeacherPowers(), scope };
  if (scope.length > 0) {
    for (const power of TEACHER_POWERS) out[power.key] = raw[power.key] === true;
  }
  for (const power of TEACHER_LIBRARY_POWERS) out[power.key] = raw[power.key] === true;
  if (out.libraryIssue || out.libraryManage || out.libraryFines || out.libraryRules) out.libraryView = true;
  return out;
}
