"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/subscriptions/options";
import { InvoiceStatus, fmtDate } from "./status";
import type { InvoiceRecord } from "./types";

// A printable tax invoice. Used by both the Super Admin and the school
// (same document, same numbers). Printing hides everything else on the page.

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}
function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? twoDigits(r) : ""].filter(Boolean).join(" ");
}

/** Indian-system amount in words: "Rupees One Lakh Twenty Thousand and Fifty Paise Only". */
export function amountInWords(amount: number): string {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const parts: string[] = [];
  const crore = Math.floor(rupees / 10_000_000);
  const lakh = Math.floor((rupees % 10_000_000) / 100_000);
  const thousand = Math.floor((rupees % 100_000) / 1000);
  const rest = rupees % 1000;
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  const words = parts.join(" ") || "Zero";
  return `Rupees ${words}${paise ? ` and ${twoDigits(paise)} Paise` : ""} Only`;
}

const KIND_LABEL: Record<string, string> = { subscription: "Subscription", renewal: "Renewal", addon: "Add-on purchase" };

export function InvoiceDocument({ invoice, className }: { invoice: InvoiceRecord; className?: string }) {
  const taxLabel = invoice.taxLabel || "GST";
  const net = invoice.subtotal - invoice.discount;
  return (
    <>
      <style>{`@media print {
        @page { margin: 14mm; }
        body * { visibility: hidden !important; }
        #sub-invoice, #sub-invoice * { visibility: visible !important; }
        #sub-invoice { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none !important; border: 0 !important; }
      }`}</style>
      <article
        id="sub-invoice"
        className={cn("mx-auto w-full max-w-[820px] overflow-hidden rounded-2xl bg-white text-slate-800 shadow-[0_20px_60px_-30px_rgba(15,23,42,0.45)] ring-1 ring-slate-200", className)}
      >
        <div className="h-1.5 bg-gradient-to-r from-[#5048e5] via-[#7c3aed] to-[#0ea5e9]" />
        <div className="p-6 sm:p-10">
          <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <Image src="/icons/icon-192x192.png" alt="" width={44} height={44} className="h-11 w-11 rounded-xl" />
              <div>
                <p className="font-heading text-[18px] font-extrabold tracking-tight text-slate-900">{invoice.seller?.name || "EduNivo"}</p>
                {invoice.seller?.legalName && <p className="text-[12px] text-slate-500">{invoice.seller.legalName}</p>}
                {invoice.seller?.address && <p className="mt-1 max-w-[300px] text-[12px] leading-relaxed text-slate-500">{invoice.seller.address}</p>}
                {invoice.seller?.gstin && <p className="mt-1 text-[12px] font-medium text-slate-600">GSTIN: {invoice.seller.gstin}</p>}
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] font-bold tracking-[0.18em] text-[#5048e5] uppercase">Tax invoice</p>
              <p className="mt-1 font-mono text-[18px] font-bold text-slate-900">{invoice.invoiceNo}</p>
              <div className="mt-2 sm:flex sm:justify-end">
                <InvoiceStatus status={invoice.status} dueDate={invoice.dueDate} />
              </div>
            </div>
          </header>

          <div className="mt-8 grid gap-6 rounded-xl bg-slate-50 p-5 ring-1 ring-slate-100 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">Billed to</p>
              <p className="mt-1.5 text-[15px] font-bold text-slate-900">{invoice.billTo?.name || "—"}</p>
              {invoice.billTo?.address && <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-500">{invoice.billTo.address}</p>}
              <p className="mt-0.5 text-[12.5px] text-slate-500">{[invoice.billTo?.email, invoice.billTo?.phone].filter(Boolean).join(" · ")}</p>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
              <dt className="text-slate-400">Issued</dt>
              <dd className="font-medium text-slate-700">{fmtDate(invoice.issuedAt)}</dd>
              <dt className="text-slate-400">{invoice.status === "paid" ? "Paid on" : "Due by"}</dt>
              <dd className="font-medium text-slate-700">{invoice.status === "paid" ? fmtDate(invoice.paidAt) : fmtDate(invoice.dueDate)}</dd>
              <dt className="text-slate-400">Type</dt>
              <dd className="font-medium text-slate-700">{KIND_LABEL[invoice.kind] ?? invoice.kind}</dd>
              {invoice.periodStart && (
                <>
                  <dt className="text-slate-400">Period</dt>
                  <dd className="font-medium text-slate-700">
                    {fmtDate(invoice.periodStart)} – {fmtDate(invoice.periodEnd)}
                  </dd>
                </>
              )}
            </dl>
          </div>

          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] tracking-wider text-slate-400 uppercase">
                  <th className="py-2.5 pr-3 font-semibold">Description</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Qty</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Rate</th>
                  <th className="py-2.5 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((l, i) => (
                  <tr key={i} className="border-b border-slate-100 align-top">
                    <td className="py-3.5 pr-3">
                      <p className="font-semibold text-slate-800">{l.description}</p>
                      {l.detail && <p className="mt-0.5 text-[12px] text-slate-500">{l.detail}</p>}
                    </td>
                    <td className="py-3.5 pr-3 text-right tabular-nums">{l.quantity}</td>
                    <td className="py-3.5 pr-3 text-right tabular-nums">{formatMoney(l.unitPrice, { decimals: true })}</td>
                    <td className="py-3.5 text-right font-medium tabular-nums">{formatMoney(l.amount, { decimals: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-6 sm:flex-row sm:items-start sm:justify-between">
            <p className="max-w-sm text-[12px] leading-relaxed text-slate-500">
              <span className="font-semibold text-slate-600">Amount in words:</span> {amountInWords(invoice.total)}
            </p>
            <dl className="w-full space-y-2 text-[13px] sm:w-72">
              <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd className="tabular-nums">{formatMoney(invoice.subtotal, { decimals: true })}</dd></div>
              {invoice.discount > 0 && (
                <div className="flex justify-between text-emerald-700"><dt>Special pricing discount</dt><dd className="tabular-nums">− {formatMoney(invoice.discount, { decimals: true })}</dd></div>
              )}
              {invoice.discount > 0 && (
                <div className="flex justify-between"><dt className="text-slate-500">Taxable value</dt><dd className="tabular-nums">{formatMoney(net, { decimals: true })}</dd></div>
              )}
              <div className="flex justify-between"><dt className="text-slate-500">{taxLabel} @ {invoice.taxPercent}%</dt><dd className="tabular-nums">{formatMoney(invoice.taxAmount, { decimals: true })}</dd></div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-[16px] font-extrabold text-slate-900">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatMoney(invoice.total, { decimals: true })}</dd>
              </div>
            </dl>
          </div>

          <footer className="mt-10 border-t border-dashed border-slate-200 pt-5 text-[11.5px] leading-relaxed text-slate-400">
            {invoice.notes && <p className="mb-2 text-slate-500">{invoice.notes}</p>}
            <p>
              This is a computer-generated invoice and does not need a signature.
              {invoice.seller?.email ? ` Questions? Write to ${invoice.seller.email}` : ""}
              {invoice.seller?.phone ? ` or call ${invoice.seller.phone}.` : ""}
            </p>
          </footer>
        </div>
      </article>
    </>
  );
}
