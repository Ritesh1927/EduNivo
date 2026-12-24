import { MODULE_ROUTES } from "./options";

// The starting Feature Catalog and package templates. Seeded into an empty
// module (upsert by key, never overwriting an edited feature); after that
// everything is edited from Super Admin > Subscription Management, and
// packages are built from whatever the catalog holds.
//
// pagePaths / apiPaths link a feature to the ERP: with "Enforce feature
// access" on, a school without the feature can't open those pages or call
// those APIs. Modules that don't exist in the ERP yet are seeded as
// "coming_soon" -- listed in packages, never sold as add-ons -- and get their
// paths when they're built (no code change: edit the feature).
//
// Packages differ ONLY by features. There is no student or user limit.

export const CATALOG_VERSION = 2;

export interface SeedFeature {
  key: string;
  name: string;
  description: string;
  highlights: string[];
  category: string;
  icon: string;
  defaultPrice: number;
  monthlyPrice: number;
  yearlyPrice: number;
  status?: "active" | "coming_soon";
  dependencies?: string[];
  pagePaths?: string[];
  apiPaths?: string[];
  isCore?: boolean;
}

const mod = (...keys: string[]) => ({
  pagePaths: keys.flatMap((k) => MODULE_ROUTES[k].paths),
  apiPaths: keys.flatMap((k) => MODULE_ROUTES[k].apis),
});
const soon = { status: "coming_soon" as const };

export const SEED_FEATURES: SeedFeature[] = [
  // Core
  { key: "dashboard", name: "Dashboard", category: "core", icon: "LayoutDashboard", isCore: true, defaultPrice: 0, monthlyPrice: 0, yearlyPrice: 0,
    description: "Role-based home with live KPIs, calendar and quick actions.", highlights: ["Live school KPIs", "Calendar & events widget", "Quick actions for every role"] },
  { key: "student_management", name: "Student Management", category: "core", icon: "Users", ...mod("students", "classes"), defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Student records, classes, sections, promotions and bulk import.", highlights: ["Complete student profiles", "Classes & sections", "Bulk Excel import"] },
  { key: "staff_management", name: "Staff Management", category: "core", icon: "GraduationCap", ...mod("teachers"), defaultPrice: 0, monthlyPrice: 799, yearlyPrice: 7990,
    description: "Teaching and non-teaching staff with roles and class mapping.", highlights: ["Staff directory", "Class teacher mapping", "Staff logins"] },
  { key: "parents", name: "Parent Portal", category: "core", icon: "UserRound", ...mod("parents"), dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Parents follow attendance, homework, fees and progress.", highlights: ["Parent logins", "Fee payment", "Progress tracking"] },
  { key: "attendance", name: "Attendance", category: "core", icon: "CalendarCheck", ...mod("attendance"), dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 799, yearlyPrice: 7990,
    description: "Daily attendance with absence alerts to parents.", highlights: ["One-tap daily register", "Absence alerts", "Monthly reports"] },
  { key: "fees", name: "Fee Management", category: "core", icon: "IndianRupee", ...mod("fees"), dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 1299, yearlyPrice: 12990,
    description: "Fee structures, collection, receipts, dues and online payment.", highlights: ["Flexible fee structures", "Receipts & dues", "Online fee payment"] },
  { key: "communication", name: "Notices & Chat", category: "core", icon: "MessageSquare", ...mod("notices", "chat"), defaultPrice: 0, monthlyPrice: 599, yearlyPrice: 5990,
    description: "Notices, circulars and chat between school and families.", highlights: ["Notices & circulars", "Teacher-parent chat", "Read tracking"] },
  { key: "admissions", name: "Admissions", category: "core", icon: "UserPlus", ...soon, dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 699, yearlyPrice: 6990,
    description: "Online enquiries, admission forms and seat tracking.", highlights: ["Online enquiry capture", "Admission workflow", "Seat availability"] },

  // Academics
  { key: "examinations", name: "Examinations", category: "academics", icon: "ClipboardList", ...mod("exams"), dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 899, yearlyPrice: 8990,
    description: "Exam schedules, marks entry and report cards.", highlights: ["Exam schedules", "Marks entry", "Printable report cards"] },
  { key: "homework", name: "Homework", category: "academics", icon: "BookOpen", ...mod("homework"), dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 399, yearlyPrice: 3990,
    description: "Assign, collect and review homework.", highlights: ["Assign by class", "Submissions", "Reminders"] },
  { key: "timetable", name: "Timetable", category: "academics", icon: "CalendarClock", ...mod("timetable"), defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Clash-free timetables for classes and teachers.", highlights: ["Period planner", "Teacher load view", "Substitutions"] },
  { key: "study_materials", name: "Study Materials", category: "academics", icon: "Library", ...mod("materials"), defaultPrice: 0, monthlyPrice: 399, yearlyPrice: 3990,
    description: "Share notes, PDFs and videos with classes.", highlights: ["Upload notes & PDFs", "Class-wise sharing", "Mobile friendly"] },
  { key: "assignments", name: "Assignments", category: "academics", icon: "FileCheck", ...soon, dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 399, yearlyPrice: 3990,
    description: "Graded assignments with rubrics, submissions and feedback.", highlights: ["Rubric grading", "File submissions", "Feedback to students"] },
  { key: "online_classes", name: "Online Classes", category: "academics", icon: "Video", ...soon, defaultPrice: 0, monthlyPrice: 1499, yearlyPrice: 14990,
    description: "Live classes with scheduling, attendance and recordings.", highlights: ["Scheduled live classes", "Auto attendance", "Recordings library"] },
  { key: "certificates", name: "Certificate Generator", category: "academics", icon: "Award", ...soon, dependencies: ["student_management"], defaultPrice: 4999, monthlyPrice: 299, yearlyPrice: 2990,
    description: "Transfer, bonafide and character certificates in one click.", highlights: ["Ready templates", "Bulk generation", "QR verification"] },
  { key: "digital_id_cards", name: "Digital ID Cards", category: "academics", icon: "IdCard", ...soon, dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 299, yearlyPrice: 2990,
    description: "Printable and digital ID cards for students and staff.", highlights: ["Photo ID templates", "QR on every card", "Bulk printing"] },

  // Campus operations
  { key: "transport", name: "Transport", category: "operations", icon: "Bus", ...soon, dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Routes, stops, vehicles and transport fees.", highlights: ["Routes & stops", "Vehicle records", "Transport fee mapping"] },
  { key: "gps_tracking", name: "GPS Bus Tracking", category: "operations", icon: "MapPin", ...soon, dependencies: ["transport"], defaultPrice: 0, monthlyPrice: 1499, yearlyPrice: 14990,
    description: "Live bus location and arrival alerts for parents.", highlights: ["Live bus map", "Arrival alerts", "Route history"] },
  { key: "hostel", name: "Hostel", category: "operations", icon: "BedDouble", ...soon, dependencies: ["student_management"], defaultPrice: 0, monthlyPrice: 899, yearlyPrice: 8990,
    description: "Rooms, allocation and hostel fees.", highlights: ["Room allocation", "Hostel attendance", "Hostel fees"] },
  { key: "library", name: "Library", category: "operations", icon: "BookMarked", ...soon, defaultPrice: 0, monthlyPrice: 599, yearlyPrice: 5990,
    description: "Catalogue, issue/return and fines.", highlights: ["Book catalogue", "Issue & return", "Overdue fines"] },
  { key: "inventory", name: "Inventory", category: "operations", icon: "Boxes", ...soon, defaultPrice: 0, monthlyPrice: 699, yearlyPrice: 6990,
    description: "Stock, purchases and asset tracking.", highlights: ["Stock registers", "Purchase entries", "Low-stock alerts"] },
  { key: "visitor_management", name: "Visitor Management", category: "operations", icon: "BadgeCheck", ...soon, defaultPrice: 0, monthlyPrice: 399, yearlyPrice: 3990,
    description: "Gate passes and a digital visitor log.", highlights: ["Digital visitor log", "Gate passes", "Pick-up authorisation"] },
  { key: "qr_attendance", name: "QR Attendance", category: "operations", icon: "QrCode", ...soon, dependencies: ["attendance"], defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Students and staff mark attendance by scanning a QR code.", highlights: ["Scan-to-mark", "Works with ID cards", "Instant parent alerts"] },
  { key: "multi_campus", name: "Multi-Campus", category: "operations", icon: "Building2", ...soon, defaultPrice: 0, monthlyPrice: 2999, yearlyPrice: 29990,
    description: "Run several branches from one account with group reports.", highlights: ["Branch switcher", "Group-level reports", "Shared settings"] },

  // Finance & HR
  { key: "hr", name: "HR Management", category: "finance_hr", icon: "Contact", ...soon, dependencies: ["staff_management"], defaultPrice: 0, monthlyPrice: 1199, yearlyPrice: 11990,
    description: "Leave, staff attendance and documents.", highlights: ["Leave management", "Staff attendance", "Document records"] },
  { key: "payroll", name: "Payroll", category: "finance_hr", icon: "Wallet", ...soon, dependencies: ["hr"], defaultPrice: 0, monthlyPrice: 1499, yearlyPrice: 14990,
    description: "Salary structures, payslips and statutory deductions.", highlights: ["Salary structures", "Payslips", "PF / TDS deductions"] },

  // Communication
  { key: "sms_integration", name: "SMS Integration", category: "communication", icon: "MessageSquareText", ...soon, defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Send notices, alerts and OTPs by SMS.", highlights: ["DLT-ready templates", "Absence & fee alerts", "Delivery reports"] },
  { key: "email_automation", name: "Email Automation", category: "communication", icon: "Mail", ...soon, defaultPrice: 0, monthlyPrice: 399, yearlyPrice: 3990,
    description: "Scheduled and triggered emails to parents and staff.", highlights: ["Fee reminders", "Event triggers", "Branded templates"] },
  { key: "whatsapp_integration", name: "WhatsApp Integration", category: "communication", icon: "MessagesSquare", ...soon, defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Notices, fee reminders and alerts on WhatsApp.", highlights: ["Official WhatsApp API", "Broadcasts to classes", "Two-way replies"] },

  // AI & automation
  { key: "ai_assistant", name: "AI Chat Assistant", category: "ai", icon: "Brain", ...mod("ai"), defaultPrice: 0, monthlyPrice: 1999, yearlyPrice: 19990,
    description: "Ask questions about your school in plain language.", highlights: ["Natural-language answers", "Lesson & notice drafts", "Smart summaries"] },
  { key: "ai_reports", name: "AI Report Generator", category: "ai", icon: "Sparkles", ...soon, dependencies: ["reports"], defaultPrice: 0, monthlyPrice: 1499, yearlyPrice: 14990,
    description: "Report-card remarks and school reports written by AI.", highlights: ["Auto report-card remarks", "Monthly summaries", "Insights in plain words"] },

  // Reports & analytics
  { key: "reports", name: "Reports", category: "insights", icon: "BarChart3", ...mod("reports"), defaultPrice: 0, monthlyPrice: 699, yearlyPrice: 6990,
    description: "Ready reports across attendance, fees and academics.", highlights: ["Attendance & fee reports", "Academic progress", "Excel export"] },
  { key: "advanced_dashboard", name: "Advanced Dashboard", category: "insights", icon: "LayoutGrid", ...soon, defaultPrice: 0, monthlyPrice: 699, yearlyPrice: 6990,
    description: "Customisable management dashboard with drill-downs.", highlights: ["Custom widgets", "Drill-down charts", "Principal's view"] },
  { key: "analytics", name: "Advanced Analytics", category: "insights", icon: "TrendingUp", ...soon, dependencies: ["reports"], defaultPrice: 0, monthlyPrice: 1499, yearlyPrice: 14990,
    description: "Trends, cohort comparisons and forecasting.", highlights: ["Trend dashboards", "Cohort comparison", "Fee forecasting"] },

  // Mobile apps
  { key: "parent_app", name: "Parent App", category: "apps", icon: "Smartphone", defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Installable app for parents: attendance, homework, fees and chat.", highlights: ["Install on any phone", "Fee payment", "Notices & chat"] },
  { key: "teacher_app", name: "Teacher App", category: "apps", icon: "TabletSmartphone", defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Attendance, homework and marks from the teacher's phone.", highlights: ["Mark attendance on the go", "Post homework", "Enter marks"] },
  { key: "mobile_app", name: "Branded School App", category: "apps", icon: "AppWindow", ...soon, defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Your own app with the school's name and logo.", highlights: ["School name & icon", "Push notifications", "Play Store listing"] },

  // Integrations & API
  { key: "api_access", name: "API Access", category: "integrations", icon: "Webhook", ...soon, defaultPrice: 0, monthlyPrice: 2499, yearlyPrice: 24990,
    description: "Secure REST API to connect your own systems.", highlights: ["REST API keys", "Webhooks", "Rate-limited & audited"] },
  { key: "third_party_integrations", name: "Third-party Integrations", category: "integrations", icon: "Plug", ...soon, defaultPrice: 0, monthlyPrice: 1499, yearlyPrice: 14990,
    description: "Connect Tally, Google Workspace, biometric devices and more.", highlights: ["Tally export", "Google Workspace", "Biometric devices"] },

  // Security & administration
  { key: "role_management", name: "Role Management", category: "security", icon: "ShieldCheck", ...mod("roles"), defaultPrice: 0, monthlyPrice: 299, yearlyPrice: 2990,
    description: "Custom roles and page-level permissions for staff.", highlights: ["Custom roles", "Page-level permissions", "Non-teaching staff roles"] },
  { key: "audit_logs", name: "Audit Logs", category: "security", icon: "ScrollText", ...mod("login_activity"), defaultPrice: 0, monthlyPrice: 299, yearlyPrice: 2990,
    description: "Login history and an audit trail of who changed what.", highlights: ["Login history", "Device & location", "Export logs"] },
  { key: "backup_restore", name: "Backup & Restore", category: "security", icon: "DatabaseBackup", ...soon, defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Scheduled backups and one-click restore of school data.", highlights: ["Daily backups", "Point-in-time restore", "Download your data"] },
  { key: "advanced_security", name: "Advanced Security", category: "security", icon: "LockKeyhole", ...soon, defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Two-factor login, IP allow-lists and session controls.", highlights: ["Two-factor login", "IP allow-list", "Session timeout rules"] },

  // Branding & growth
  { key: "custom_branding", name: "Custom Branding", category: "platform", icon: "Palette", defaultPrice: 9999, monthlyPrice: 799, yearlyPrice: 7990,
    description: "Your logo and colours across the platform and documents.", highlights: ["School logo & colours", "Branded documents", "Branded emails"] },
  { key: "custom_domain", name: "Custom Domain", category: "platform", icon: "Globe", ...soon, dependencies: ["custom_branding"], defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Run EduNivo on your own web address.", highlights: ["erp.yourschool.in", "Free SSL", "Branded login page"] },
  { key: "crm", name: "Admissions CRM", category: "platform", icon: "Target", ...soon, dependencies: ["admissions"], defaultPrice: 0, monthlyPrice: 1299, yearlyPrice: 12990,
    description: "Lead pipeline, follow-ups and campaign tracking.", highlights: ["Lead pipeline", "Follow-up reminders", "Source tracking"] },
  { key: "marketing_tools", name: "Marketing Tools", category: "platform", icon: "Megaphone", ...soon, defaultPrice: 0, monthlyPrice: 999, yearlyPrice: 9990,
    description: "Campaigns, landing pages and admission-season promotions.", highlights: ["Campaign builder", "Landing pages", "Lead capture forms"] },
  { key: "content_creator", name: "Content Creator", category: "platform", icon: "PenTool", ...soon, defaultPrice: 0, monthlyPrice: 799, yearlyPrice: 7990,
    description: "Design posters, circulars and social posts from templates.", highlights: ["Poster templates", "Social media posts", "Brand kit"] },
  { key: "referral_program", name: "Referral Program", category: "platform", icon: "Gift", ...soon, defaultPrice: 0, monthlyPrice: 499, yearlyPrice: 4990,
    description: "Reward parents who refer new admissions.", highlights: ["Referral links", "Reward tracking", "Leaderboard"] },
];

const BASIC = [
  "dashboard", "student_management", "staff_management", "parents", "attendance", "fees", "communication", "admissions",
  "examinations", "homework", "timetable", "reports", "role_management", "parent_app",
];
const STANDARD = [
  ...BASIC,
  "study_materials", "assignments", "certificates", "digital_id_cards", "qr_attendance", "transport", "library", "inventory", "visitor_management",
  "hr", "sms_integration", "email_automation", "advanced_dashboard", "teacher_app", "audit_logs", "backup_restore",
];
const PREMIUM = SEED_FEATURES.map((f) => f.key);

export interface SeedPackage {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  highlights: string[];
  badge: string;
  icon: string;
  ctaLabel: string;
  color: string;
  monthlyPrice: number;
  yearlyPrice: number;
  featureKeys: string[];
  isPopular: boolean;
  sortOrder: number;
}

export const SEED_PACKAGES: SeedPackage[] = [
  {
    name: "Basic", slug: "basic", tagline: "Run the essentials", color: "blue", icon: "Rocket", badge: "", ctaLabel: "Get started",
    monthlyPrice: 4999, yearlyPrice: 49990, featureKeys: BASIC, isPopular: false, sortOrder: 1,
    description: "Everything a school needs to go digital: students, staff, attendance, fees, exams, homework and parent communication.",
    highlights: ["Students, staff & parent portal", "Attendance, fees & exams", "Homework & timetable", "Notices & parent chat", "Parent app & standard reports"],
  },
  {
    name: "Standard", slug: "standard", tagline: "For growing schools", color: "violet", icon: "Layers", badge: "Most popular", ctaLabel: "Choose Standard",
    monthlyPrice: 8999, yearlyPrice: 89990, featureKeys: STANDARD, isPopular: true, sortOrder: 2,
    description: "Basic plus campus operations, automation and staff tools: transport, library, QR attendance, ID cards, SMS & email, HR and audit logs.",
    highlights: ["Everything in Basic", "Transport, library & front office", "QR attendance & digital ID cards", "SMS & email automation", "Teacher app, HR, audit logs & backups"],
  },
  {
    name: "Premium", slug: "premium", tagline: "The complete platform", color: "amber", icon: "Crown", badge: "Enterprise", ctaLabel: "Go Premium",
    monthlyPrice: 14999, yearlyPrice: 149990, featureKeys: PREMIUM, isPopular: false, sortOrder: 3,
    description: "Every module: AI assistant and AI reports, payroll, hostel, GPS tracking, WhatsApp, API & integrations, multi-campus and full branding.",
    highlights: ["Everything in Standard", "AI chat assistant & AI reports", "Payroll, hostel & GPS bus tracking", "WhatsApp, API & integrations", "Custom branding, domain & multi-campus"],
  },
];
