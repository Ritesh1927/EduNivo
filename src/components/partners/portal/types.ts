// Shapes returned by the Partner Portal API (/api/partners/me...).

export interface PortalMe {
  profile: { id: string; name: string; email: string; phone: string; payout: Record<string, string>; mustChangePassword: boolean; joinedAt: string; [k: string]: unknown };
  codes: {
    _id: string; code: string; link: string; status: string; discountType: "flat" | "percentage"; discountValue: number; commissionType: "flat" | "percentage";
    commissionValue: number; commissionPlan: "first_payment" | "lifetime"; renewalCommissionValue: number | null; usedCount: number; usageLimit: number | null; expiresAt: string | null;
  }[];
  minWithdrawal: number;
}

