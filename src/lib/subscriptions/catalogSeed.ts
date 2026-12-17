import type { FeatureCategory, PackageColor } from "./options";

// The starting Feature Catalog and package templates. Used ONCE, to seed
// an empty catalog (upsert by key, never overwriting an edited feature);
// after that everything is edited from Super Admin > Subscription
// Management, and packages are built from whatever the catalog holds.

export interface SeedFeature {
  key: string;
  name: string;
  description: string;
  highlights: string[];
  category: FeatureCategory;
  icon: string;
  defaultPrice: number;
  monthlyPrice: number;
  yearlyPrice: number;
  status?: "active" | "coming_soon";
  dependencies?: string[];
  moduleKeys?: string[];
  isCore?: boolean;
}

export const SEED_FEATURES: SeedFeature[] = [
  // Core
  { key: "dashboard", name: "Dashboard", category: "core", icon: "LayoutDashboard", isCore: true, moduleKeys: ["dashboard"], defaultPrice: 0, monthlyPrice: 0, yearlyPrice: 0,
    description: "Role-based home with live KPIs, calendar and quick actions.", highlights: ["Live school KPIs", "Calendar & events widget", "Quick actions for every role"] },
  { key: "student_management", name: "Student Management", category: "core", icon: "Users", moduleKeys: ["students", "classes"], defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Student records, classes, sections, promotions and bulk import.", highlights: ["Complete student profiles", "Classes & sections", "Bulk Excel import"] },
  { key: "staff_management", name: "Staff Management", category: "core", icon: "GraduationCap", moduleKeys: ["teachers"], defaultPrice: 0, monthlyPrice: 799, yearlyPrice: 7990,
    description: "Teaching and non-teaching staff with roles and permissions.", highlights: ["Staff directory", "Role-based access", "Class teacher mapping"] },
  { key: "admissions", name: "Admissions", category: "core", icon: "UserPlus", dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 699, yearlyPrice: 6990,
    description: "Online enquiries, admission forms and seat tracking.", highlights: ["Online enquiry capture", "Admission workflow", "Seat availability"] },
  { key: "attendance", name: "Attendance", category: "core", icon: "CalendarCheck", moduleKeys: ["attendance"], dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 799, yearlyPrice: 7990,
    description: "Daily attendance with absence alerts to parents.", highlights: ["One-tap daily register", "Absence alerts", "Monthly reports"] },
  { key: "fees", name: "Fee Management", category: "core", icon: "IndianRupee", moduleKeys: ["fees"], dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 1299, yearlyPrice: 12990,
    description: "Fee structures, collection, receipts, dues and online payment.", highlights: ["Flexible fee structures", "Receipts & dues", "Online fee payment"] },
  { key: "parents", name: "Parent Portal", category: "core", icon: "UserRound", dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Parents follow attendance, homework, fees and progress.", highlights: ["Parent app access", "Fee payment", "Progress tracking"] },
  { key: "communication", name: "Communication", category: "core", icon: "MessageSquare", moduleKeys: ["notices", "chat"], defaultPrice: 0, monthlyPrice: 599, yearlyPrice: 5990,
    description: "Notices, circulars and chat between school and families.", highlights: ["Notices & circulars", "Teacher-parent chat", "Read tracking"] },

  // Academics
  { key: "examinations", name: "Examinations", category: "academics", icon: "ClipboardList", moduleKeys: ["exams"], dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 899, yearlyPrice: 8990,
    description: "Exam schedules, marks entry and report cards.", highlights: ["Exam schedules", "Marks entry", "Printable report cards"] },
  { key: "homework", name: "Homework", category: "academics", icon: "BookOpen", moduleKeys: ["homework"], dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 399, yearlyPrice: 3990,
    description: "Assign, collect and review homework.", highlights: ["Assign by class", "Submissions", "Reminders"] },
  { key: "timetable", name: "Timetable", category: "academics", icon: "CalendarClock", moduleKeys: ["timetable"], defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Clash-free timetables for classes and teachers.", highlights: ["Period planner", "Teacher load view", "Substitutions"] },
  { key: "study_materials", name: "Study Materials", category: "academics", icon: "Library", moduleKeys: ["materials"], defaultPrice: 0, monthlyPrice: 399, yearlyPrice: 3990,
    description: "Share notes, PDFs and videos with classes.", highlights: ["Upload notes & PDFs", "Class-wise sharing", "Mobile friendly"] },
  { key: "certificates", name: "Certificates", category: "academics", icon: "Award", dependencies: ["student_management"], defaultPrice: 4999, monthlyPrice: 299, yearlyPrice: 2990,
    description: "Transfer, bonafide and character certificates in one click.", highlights: ["Ready templates", "Bulk generation", "QR verification"] },

  // Operations
  { key: "transport", name: "Transport", category: "operations", icon: "Bus", dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Routes, stops, vehicles and transport fees.", highlights: ["Routes & stops", "Vehicle records", "Transport fee mapping"] },
  { key: "library", name: "Library", category: "operations", icon: "Library", defaultPrice: 0, monthlyPrice: 599, yearlyPrice: 5990,
    description: "Catalogue, issue/return and fines.", highlights: ["Book catalogue", "Issue & return", "Overdue fines"] },
  { key: "inventory", name: "Inventory", category: "operations", icon: "Boxes", defaultPrice: 0, monthlyPrice: 699, yearlyPrice: 6990,
    description: "Stock, purchases and asset tracking.", highlights: ["Stock registers", "Purchase entries", "Low-stock alerts"] },
  { key: "visitor_management", name: "Visitor Management", category: "operations", icon: "BadgeCheck", defaultPrice: 0, monthlyPrice: 399, yearlyPrice: 3990,
    description: "Gate passes and a digital visitor log.", highlights: ["Digital visitor log", "Gate passes", "Pick-up authorisation"] },
  { key: "hostel", name: "Hostel", category: "operations", icon: "BedDouble", dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 899, yearlyPrice: 8990,
    description: "Rooms, allocation and hostel fees.", highlights: ["Room allocation", "Hostel attendance", "Hostel fees"] },

  // Finance & HR
  { key: "hr", name: "HR Management", category: "finance_hr", icon: "Contact", dependencies: ["staff_management"], defaultPrice: 0, monthlyPrice: 1199, yearlyPrice: 11990,
    description: "Leave, staff attendance and documents.", highlights: ["Leave management", "Staff attendance", "Document records"] },
  { key: "payroll", name: "Payroll", category: "finance_hr", icon: "Wallet", dependencies: ["hr"], defaultPrice: 0, monthlyPrice: 1499, yearlyPrice: 14990,
    description: "Salary structures, payslips and statutory deductions.", highlights: ["Salary structures", "Payslips", "PF / TDS deductions"] },

  // Insights & AI
  { key: "reports", name: "Reports", category: "insights", icon: "BarChart3", moduleKeys: ["reports"], defaultPrice: 0, monthlyPrice: 699, yearlyPrice: 6990,
    description: "Ready reports across attendance, fees and academics.", highlights: ["Attendance & fee reports", "Academic progress", "Excel export"] },
  { key: "analytics", name: "Advanced Analytics", category: "insights", icon: "TrendingUp", dependencies: ["reports"], defaultPrice: 0, monthlyPrice: 1499, yearlyPrice: 14990,
    description: "Trends, cohort comparisons and forecasting.", highlights: ["Trend dashboards", "Cohort comparison", "Fee forecasting"] },
  { key: "ai_assistant", name: "AI Assistant", category: "insights", icon: "Brain", moduleKeys: ["ai"], defaultPrice: 0, monthlyPrice: 1999, yearlyPrice: 19990,
    description: "Ask questions about your school in plain language.", highlights: ["Natural-language answers", "Lesson & notice drafts", "Smart summaries"] },

  // Platform & Growth
  { key: "crm", name: "Admissions CRM", category: "platform", icon: "Target", dependencies: ["admissions"], defaultPrice: 0, monthlyPrice: 1299, yearlyPrice: 12990,
    description: "Lead pipeline, follow-ups and campaign tracking.", highlights: ["Lead pipeline", "Follow-up reminders", "Source tracking"] },
  { key: "api_access", name: "API Access", category: "platform", icon: "Webhook", defaultPrice: 0, monthlyPrice: 2499, yearlyPrice: 24990,
    description: "Secure REST API to connect your own systems.", highlights: ["REST API keys", "Webhooks", "Rate-limited & audited"] },
  { key: "mobile_app", name: "Mobile App", category: "platform", icon: "Smartphone", defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Installable app for staff, parents and students.", highlights: ["Installable app", "Push-ready", "Works on any phone"] },
  { key: "custom_branding", name: "Custom Branding", category: "platform", icon: "Palette", defaultPrice: 9999, monthlyPrice: 799, yearlyPrice: 7990,
    description: "Your logo, colours and domain across the platform.", highlights: ["School logo & colours", "Branded documents", "Custom domain"] },
];

const BASIC = ["dashboard", "student_management", "staff_management", "admissions", "attendance", "fees", "parents", "communication"];
const STANDARD = [...BASIC, "examinations", "homework", "timetable", "study_materials", "transport", "library", "inventory", "reports", "certificates", "visitor_management"];
const PREMIUM = SEED_FEATURES.map((f) => f.key);

export interface SeedPackage {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  color: PackageColor;
  monthlyPrice: number;
  yearlyPrice: number;
  featureKeys: string[];
  isPopular: boolean;
  sortOrder: number;
}

export const SEED_PACKAGES: SeedPackage[] = [
  { name: "Basic", slug: "basic", tagline: "Run the essentials", color: "blue", monthlyPrice: 4999, yearlyPrice: 49990, featureKeys: BASIC, isPopular: false, sortOrder: 1,
    description: "Everything a school needs to go digital: students, admissions, attendance, fees, parents and communication." },
  { name: "Standard", slug: "standard", tagline: "For growing schools", color: "violet", monthlyPrice: 8999, yearlyPrice: 89990, featureKeys: STANDARD, isPopular: true, sortOrder: 2,
    description: "Basic plus academics, transport, library, inventory, reports, certificates and visitor management." },
  { name: "Premium", slug: "premium", tagline: "The complete platform", color: "amber", monthlyPrice: 14999, yearlyPrice: 149990, featureKeys: PREMIUM, isPopular: false, sortOrder: 3,
    description: "Every module, including HR, payroll, AI, analytics, CRM, API access, mobile app and custom branding." },
];
