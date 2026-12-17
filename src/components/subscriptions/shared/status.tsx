"use client";

import { useState } from "react";
import { StatusPill, type StatusTone } from "@/components/super-admin/ui";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/subscriptions/options";

// One status vocabulary for the whole module (pill + label, never colour alone).

const SUB: Record<string, [string, StatusTone]> = {
  active: ["Active", "success"],
  trial: ["Trial", "info"],
  expired: ["Expired", "danger"],
  suspended: ["Suspended", "danger"],
  cancelled: ["Cancelled", "neutral"],
};
const PAY: Record<string, [string, StatusTone]> = {
  paid: ["Paid", "success"],
  pending: ["Payment due", "warning"],
  overdue: ["Overdue", "danger"],
  partial: ["Part paid", "warning"],
};
const ORDER: Record<OrderStatus, StatusTone> = {
  pending: "warning",
  payment_pending: "warning",
  paid: "info",
  verified: "progress",
  activated: "success",
  cancelled: "neutral",
  refunded: "danger",
};
const LIC: Record<string, [string, StatusTone]> = {
  active: ["Active", "success"],
  expired: ["Expired", "danger"],
  revoked: ["Revoked", "neutral"],
  refunded: ["Refunded", "danger"],
};
const INV: Record<string, [string, StatusTone]> = {
  paid: ["Paid", "success"],
  due: ["Due", "warning"],
  void: ["Void", "neutral"],
};
const PKG: Record<string, [string, StatusTone]> = {
  draft: ["Draft", "neutral"],
  published: ["Published", "success"],
  archived: ["Archived", "danger"],
};

function pill(map: Record<string, [string, StatusTone]>, s: string, className?: string) {
  const [label, tone] = map[s] ?? [s, "neutral" as StatusTone];
  return <StatusPill label={label} tone={tone} className={className} />;
}

export const SubStatus = ({ status, className }: { status: string; className?: string }) => pill(SUB, status, className);
export const PayStatus = ({ status, className }: { status: string; className?: string }) => pill(PAY, status, className);
export const LicenseStatus = ({ status, className }: { status: string; className?: string }) => pill(LIC, status, className);
export const PackageStatus = ({ status, className }: { status: string; className?: string }) => pill(PKG, status, className);
export function InvoiceStatus({ status, dueDate, className }: { status: string; dueDate?: string | null; className?: string }) {
  const [now] = useState(() => Date.now());
  if (status === "due" && dueDate && new Date(dueDate).getTime() < now) return <StatusPill label="Overdue" tone="danger" className={className} />;
  return pill(INV, status, className);
}
export function OrderStatusPill({ status, className }: { status: string; className?: string }) {
  return <StatusPill label={ORDER_STATUS_LABELS[status as OrderStatus] ?? status} tone={ORDER[status as OrderStatus] ?? "neutral"} className={className} />;
}

export function fmtDate(v: string | Date | null | undefined, withTime = false): string {
  if (!v) return "—";
  return new Date(v).toLocaleString("en-IN", withTime ? { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" });
}

export function dateInput(v: string | Date | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}
