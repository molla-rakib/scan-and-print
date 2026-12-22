import "server-only"
import { randomToken } from "@/lib/crypto"
import { connectDb } from "@/lib/db"
import { Order, type OrderDoc } from "@/lib/models"

/** Longest a checkout or payment callback may hold an order (bKash calls time out after 30 s each). */
const LOCK_MS = 90_000

export type LockResult<T> = { status: "done"; value: T } | { status: "busy" } | { status: "missing" }

/**
 * Runs `fn` with the order to itself: checkout and the bKash callback both change an unpaid order and its
 * files, and without this one could re-price the files while the other places the order (paying for a
 * cheap order but printing an expensive one). The order is read after the lock is taken, so `fn` always
 * sees the latest state. "busy" when another request holds the lock, "missing" when there is no such order.
 */
export async function withOrderLock<T>(publicId: string, fn: (order: OrderDoc) => Promise<T>): Promise<LockResult<T>> {
  await connectDb()
  const lockId = randomToken(12)
  const now = new Date()
  const order = await Order.findOneAndUpdate(
    { publicId, $or: [{ "lock.until": { $exists: false } }, { "lock.until": { $lte: now } }] },
    { $set: { "lock.id": lockId, "lock.until": new Date(now.getTime() + LOCK_MS) } },
    { returnDocument: "after" }
  )
  if (!order) return (await Order.exists({ publicId })) ? { status: "busy" } : { status: "missing" }
  try {
    return { status: "done", value: await fn(order) }
  } finally {
    // Only our own lock: if this ran past LOCK_MS, someone else may hold the order by now.
    await Order.updateOne({ _id: order._id, "lock.id": lockId }, { $unset: { lock: 1 } }).catch((error) =>
      console.error("Could not release order lock", publicId, error)
    )
  }
}

/** withOrderLock(), waiting up to `waitMs` for another request to finish with the order first. */
export async function withOrderLockWait<T>(publicId: string, fn: (order: OrderDoc) => Promise<T>, waitMs = 8000) {
  const until = Date.now() + waitMs
  for (;;) {
    const result = await withOrderLock(publicId, fn)
    if (result.status !== "busy" || Date.now() >= until) return result
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}
