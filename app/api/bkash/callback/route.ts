import { NextResponse, type NextRequest } from "next/server"
import { executePayment, shopBkashCredentials } from "@/lib/bkash"
import { env } from "@/lib/env"
import { placeOrder } from "@/lib/jobs"
import { PrintJob, Shop } from "@/lib/models"
import { withOrderLockWait } from "@/lib/order-lock"

type Outcome = "" | "failed" | "cancelled"

/**
 * bKash redirects the customer here after the payment page. The order is locked meanwhile, so checkout
 * can't re-price its files between our amount check and placing the order.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  // "job" is what payments started before orders could hold several files used.
  const publicId = params.get("order") ?? params.get("job") ?? ""
  const paymentId = params.get("paymentID") ?? ""
  const status = params.get("status")
  const back = (outcome: Outcome) =>
    NextResponse.redirect(`${env.appUrl}/j/${encodeURIComponent(publicId)}${outcome ? `?payment=${outcome}` : ""}`)

  if (!publicId) return NextResponse.redirect(env.appUrl)
  const result = await withOrderLockWait(publicId, async (order): Promise<Outcome> => {
    // Already processed (e.g. the customer refreshed the callback page).
    if (order.status !== "pending_payment") return ""
    if (!paymentId || order.bkash?.paymentId !== paymentId) return "failed"
    if (status !== "success") return status === "cancel" ? "cancelled" : "failed"

    const shop = await Shop.findById(order.shopId)
    const creds = shop && shopBkashCredentials(shop)
    if (!creds) return "failed"

    // What the files cost now; with the lock held, nobody can change them before the order is placed.
    const jobs = await PrintJob.find({ orderId: order._id, status: "pending_payment" }).select("amount")
    const due = Math.round(Math.max(order.amount, jobs.reduce((sum, job) => sum + job.amount, 0)) * 100) / 100
    try {
      const paid = await executePayment(creds, paymentId)
      if (!paid.completed) return "failed"
      if (paid.amount === undefined || paid.amount + 0.001 < due) {
        console.error("bKash paid less than the order costs", publicId, paymentId, paid.amount, due)
        return "failed"
      }
      await placeOrder(order._id, ["pending_payment"], { "bkash.trxId": paid.trxId, "bkash.payer": paid.payer })
      return ""
    } catch (error) {
      console.error("bKash execute failed", publicId, error)
      return "failed"
    }
  })

  if (result.status === "missing") return NextResponse.redirect(env.appUrl)
  // Another request still holds the order: nothing was charged (bKash only takes the money on execute).
  if (result.status === "busy") return back("failed")
  return back(result.value)
}
