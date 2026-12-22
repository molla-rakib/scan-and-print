import "server-only"
import { containsRegex, type ListParams } from "@/lib/list-params"
import { Shop, SubscriptionPayment } from "@/lib/models"
import { MANUAL_METHODS } from "../queries"

/** Search box: shop name (via the shops' ids), TrxID or sender number. Empty `q` adds no condition. */
async function paymentSearch(q: string) {
  const regex = containsRegex(q)
  if (!regex) return {}
  const shops = await Shop.find({ name: regex }).select("_id")
  return { $or: [{ shopId: { $in: shops.map((s) => s._id) } }, { trxId: regex }, { senderNumber: regex }] }
}

async function loadPage(base: Record<string, unknown>, sort: Record<string, 1 | -1>, { q, skip, limit }: ListParams) {
  const filter = { ...base, ...(await paymentSearch(q)) }
  const [rows, total] = await Promise.all([
    SubscriptionPayment.find(filter).sort(sort).skip(skip).limit(limit),
    SubscriptionPayment.countDocuments(filter),
  ])
  return { rows, total }
}

/** Shop names of the payments on screen. */
async function shopNames(rows: { shopId: unknown }[]) {
  const shops = await Shop.find({ _id: { $in: rows.map((p) => p.shopId) } }).select("name")
  return (id: unknown) => shops.find((s) => s._id.equals(id as string))?.name ?? "—"
}

/** Manual payments waiting for approval, oldest first. */
export async function loadWaitingPayments(list: ListParams) {
  const page = await loadPage({ status: "pending", method: { $in: MANUAL_METHODS } }, { createdAt: 1, _id: 1 }, list)
  return { ...page, shopName: await shopNames(page.rows) }
}

/** The payment history, newest first. Abandoned gateway attempts stay pending; they are noise here. */
export async function loadPaymentHistory(list: ListParams) {
  const page = await loadPage({ $nor: [{ status: "pending", method: { $nin: MANUAL_METHODS } }] }, { createdAt: -1, _id: -1 }, list)
  return { ...page, shopName: await shopNames(page.rows) }
}

/** One subscription payment as loaded for the tables. */
export type PaymentRow = Awaited<ReturnType<typeof loadPage>>["rows"][number]
