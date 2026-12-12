import { Suspense } from "react";
import type { Metadata } from "next";
import "@/components/marketing/marketing.css";
import { CheckCircle2 } from "lucide-react";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { SiteFooter } from "@/components/marketing/CtaAndFooter";
import { Eyebrow, GradientText } from "@/components/marketing/ui";
import { CARD } from "@/components/marketing/styles";
import { BRAND } from "@/components/marketing/content";
import { RegisterSchoolForm } from "@/components/partners/public/RegisterSchoolForm";

export const metadata: Metadata = {
  title: `Register your school · ${BRAND.name}`,
  description: `Bring your school onto ${BRAND.name}: admissions, attendance, fees, exams and parent communication in one place.`,
};

const POINTS = ["Free onboarding, setup and data import", "Training for admins and teachers", "Parent, teacher and student apps included", "Dedicated support after go-live"];

// Public school registration: the landing page for partner referral links
// (/register?ref=CODE). Submissions go to the Partner module, never
// straight into the ERP; a Super Admin creates the school as usual.
export default function RegisterPage() {
  return (
    <div className="ms-landing min-h-screen bg-[#F8F8FE] font-sans text-foreground antialiased">
      <SiteHeader />
      <main className="mx-auto grid max-w-6xl gap-10 px-5 pt-28 pb-20 sm:px-8 sm:pt-36 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <div className="lg:sticky lg:top-32">
          <Eyebrow>Register your school</Eyebrow>
          <h1 className="mt-5 font-heading text-[34px] leading-[1.1] font-extrabold tracking-tight sm:text-[48px]">
            Run your whole school from <GradientText>one dashboard</GradientText>
          </h1>
          <p className="mt-5 text-[16px] leading-relaxed text-muted-foreground sm:text-[17px]">
            Tell us about your school and our team will set up {BRAND.name} for you: classes, fees, staff and students, ready in days.
          </p>
          <ul className="mt-7 space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-[15px]">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-success" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <div className={`${CARD} p-5 sm:p-8`}>
          <Suspense fallback={<div className="h-96" />}>
            <RegisterSchoolForm />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
