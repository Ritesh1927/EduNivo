"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, CreditCard, Loader2, Printer } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSaData } from "@/components/partners/admin/kit";
import { schoolRequest } from "@/lib/subscriptions/client";
import { InvoiceDocument } from "@/components/subscriptions/shared/InvoiceDocument";
import { usePayInvoice } from "@/components/subscriptions/school/usePayInvoice";
import type { InvoiceRecord } from "@/components/subscriptions/shared/types";

export default function SchoolInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useAuth();
  const isAdmin = user?.role === "schooladmin";
  const { data, error, reload } = useSaData<InvoiceRecord>(isAdmin ? `/subscription/invoices/${id}` : null, schoolRequest);
  const { pay, payingId } = usePayInvoice(reload);

  return (
    <div className="space-y-5">
      <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/subscription?tab=invoices" className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[13.5px] font-medium ring-1 ring-border hover:bg-muted">
          <ArrowLeft className="h-4 w-4" /> Invoices
        </Link>
        <div className="flex gap-2">
          {data?.status === "due" && (
            <Button className="h-10 rounded-xl" disabled={!!payingId} onClick={() => pay(data._id)}>
              {payingId ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Pay now
            </Button>
          )}
          <Button variant="outline" className="h-10 rounded-xl" onClick={() => window.print()} disabled={!data}>
            <Printer className="h-4 w-4" /> Print / Save PDF
          </Button>
        </div>
      </div>
      {!isAdmin && user ? (
        <p className="card-premium mx-auto max-w-[820px] p-8 text-center text-sm text-muted-foreground">Only the school admin can view subscription invoices.</p>
      ) : error && !data ? (
        <div className="card-premium mx-auto flex max-w-[820px] flex-col items-center gap-3 p-10 text-center">
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" className="rounded-xl" onClick={reload}>Try again</Button>
        </div>
      ) : data ? (
        <InvoiceDocument invoice={data} />
      ) : (
        <Skeleton className="mx-auto h-[700px] max-w-[820px] rounded-2xl" />
      )}
    </div>
  );
}
