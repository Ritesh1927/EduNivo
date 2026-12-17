"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { announceSubscriptionChange, schoolRequest } from "@/lib/subscriptions/client";
import { payOrder, type GatewayCheckout } from "./checkout";

/**
 * "Pay now" for a due subscription invoice (pay(id)) or an unpaid add-on
 * order (pay(id, "order")): opens Razorpay, then the server verifies and
 * activates / marks it paid.
 */
export function usePayInvoice(onPaid: () => void) {
  const [payingId, setPayingId] = useState<string | null>(null);
  const pay = useCallback(
    async (id: string, kind: "invoice" | "order" = "invoice") => {
      setPayingId(id);
      try {
        const res = await schoolRequest<{ data: { order: { _id: string; orderNo: string; total: number }; checkout: GatewayCheckout } }>(kind === "order" ? `/subscription/orders/${id}/pay` : `/subscription/invoices/${id}/pay`, { method: "POST" });
        const result = await payOrder({
          orderId: res.data.order._id,
          checkout: res.data.checkout,
          description: `${kind === "order" ? "Add-on order" : "Invoice payment"} · ${res.data.order.orderNo}`,
          onFailed: (m) => toast.error(m),
        });
        if (result === "paid") {
          toast.success(kind === "order" ? "Payment received. Your add-ons are live." : "Payment received. Thank you!");
          announceSubscriptionChange();
          onPaid();
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Payment failed.");
      } finally {
        setPayingId(null);
      }
    },
    [onPaid],
  );
  return { pay, payingId };
}
