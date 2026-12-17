"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminPanel, ErrorBlock } from "@/components/super-admin/ui";
import { useSaData } from "@/components/partners/admin/kit";
import { InvoiceDocument } from "@/components/subscriptions/shared/InvoiceDocument";
import type { InvoiceRecord } from "@/components/subscriptions/shared/types";

export default function AdminInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, reload } = useSaData<InvoiceRecord>(`/superadmin/subscriptions/invoices/${id}`);
  if (error && !data) return <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>;
  return (
    <div className="space-y-5">
      <div className="mx-auto flex max-w-[820px] items-center justify-between gap-3">
        <Link href="/super-admin/subscriptions/invoices" className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[13.5px] font-medium ring-1 ring-border hover:bg-muted"><ArrowLeft className="h-4 w-4" /> Invoices</Link>
        <Button variant="outline" className="h-10 rounded-xl" onClick={() => window.print()} disabled={!data}><Printer className="h-4 w-4" /> Print / Save PDF</Button>
      </div>
      {data ? <InvoiceDocument invoice={data} /> : <Skeleton className="mx-auto h-[700px] max-w-[820px] rounded-2xl" />}
    </div>
  );
}
