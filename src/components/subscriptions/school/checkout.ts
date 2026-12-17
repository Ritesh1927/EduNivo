"use client";

import { loadRazorpayScript, openRazorpayCheckout, type RazorpayCheckoutResult } from "@/lib/razorpay-client";
import { schoolRequest } from "@/lib/subscriptions/client";

export interface GatewayCheckout {
  orderId: string;
  amount: number; // paise
  currency: string;
  keyId: string;
}

type CheckoutOptions = Parameters<typeof openRazorpayCheckout>[0] & { modal?: { ondismiss?: () => void } };

/**
 * Opens Razorpay Checkout for a subscription order and, on success, has the
 * server verify the signature and activate the order. Resolves "paid" once
 * the server confirms, or "dismissed" if the school closes the window.
 * Prices are never sent from here: the amount comes from the server order.
 */
export async function payOrder(opts: {
  orderId: string;
  checkout: GatewayCheckout;
  description: string;
  schoolName?: string;
  email?: string;
  onFailed?: (message: string) => void;
}): Promise<"paid" | "dismissed"> {
  await loadRazorpayScript();
  return new Promise((resolve, reject) => {
    let settled = false;
    const options: CheckoutOptions = {
      key: opts.checkout.keyId,
      amount: opts.checkout.amount,
      currency: opts.checkout.currency,
      name: "EduNivo",
      description: opts.description,
      order_id: opts.checkout.orderId,
      notes: { purpose: "EduNivo subscription" },
      theme: { color: "#4F46E5" },
      prefill: { name: opts.schoolName || "", email: opts.email || "" },
      handler: (response: RazorpayCheckoutResult) => {
        settled = true;
        schoolRequest(`/subscription/orders/${opts.orderId}/verify`, { method: "POST", body: response })
          .then(() => resolve("paid"))
          .catch(reject);
      },
      modal: {
        ondismiss: () => {
          if (!settled) resolve("dismissed");
        },
      },
    };
    const rzp = openRazorpayCheckout(options);
    rzp.on("payment.failed", (r) => opts.onFailed?.(r.error?.description || "The payment did not go through."));
    rzp.open();
  });
}
