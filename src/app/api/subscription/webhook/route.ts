import { NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/razorpayRoute";
import { settleFromWebhook } from "@/lib/subscriptions/orders";
import { siteOrigin } from "@/lib/subscriptions/http";

// POST /api/subscription/webhook -- Razorpay's server-to-server confirmation
// for add-on and invoice payments (payment.captured / order.paid). Add this
// URL as a second webhook in the Razorpay dashboard with the same secret
// (RAZORPAY_WEBHOOK_SECRET); the existing /api/payments/webhook is left
// untouched. Only orders this module created (notes.kind) are acted on, and
// activation is idempotent, so the browser callback and this webhook can
// both arrive safely. Always answers 2xx quickly once the signature is
// valid, so Razorpay doesn't retry forever.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ success: false, message: "Invalid signature." }, { status: 400 });
  }
  let body: { event?: string; payload?: Record<string, { entity?: Record<string, unknown> }> };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ success: false, message: "Invalid payload." }, { status: 400 });
  }
  try {
    const event = String(body.event || "");
    if (event !== "payment.captured" && event !== "order.paid") return NextResponse.json({ success: true });
    const payment = body.payload?.payment?.entity || {};
    const order = body.payload?.order?.entity || {};
    const notes = ((payment.notes || order.notes || {}) as Record<string, string>) || {};
    const razorpayOrderId = String(payment.order_id || order.id || "");
    const paymentId = String(payment.id || "");
    if (!razorpayOrderId || !paymentId) return NextResponse.json({ success: true });
    // Fee payments and anything else not created by this module are ignored here.
    if (notes.kind && notes.kind !== "edunivo_subscription") return NextResponse.json({ success: true });
    const amount = typeof payment.amount === "number" ? payment.amount : null;
    await settleFromWebhook(razorpayOrderId, paymentId, amount, siteOrigin(req));
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[subscriptions/webhook]", err);
    // 500 so Razorpay retries a genuine failure (activation is idempotent).
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
