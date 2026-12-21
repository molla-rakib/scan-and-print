import "server-only"
import type { Types } from "mongoose"
import { randomCode } from "@/lib/crypto"
import { ReferralCredit, Shop, SubscriptionPayment, type ShopDoc } from "@/lib/models"
import { REFERRAL_CODE_LENGTH } from "@/lib/referral-code"

// Referral bonus: a shop shares its code; a shop that joins with it gets a welcome bonus, and the first time
// that shop really pays us, the one who invited it gets a bonus too. Bonuses are taka off the subscription,
// taken from the next payment (at most REFERRAL_MAX_PERCENT of it, see referralCreditFor).
//
// The balance is never stored: it is the ReferralCredit records minus the `creditUsed` of the shop's payments,
// so a rejected or cancelled payment gives its bonus back by itself.

export type ReferralBalance = { earned: number; available: number }

/** Bonus earned in total and still available, for each of these shops. */
export async function referralBalances(shopIds: Types.ObjectId[]) {
  type Sum = { _id: Types.ObjectId; total: number }
  const [earned, used] = await Promise.all([
    ReferralCredit.aggregate<Sum>([{ $match: { shopId: { $in: shopIds } } }, { $group: { _id: "$shopId", total: { $sum: "$amount" } } }]),
    SubscriptionPayment.aggregate<Sum>([
      {
        $match: {
          shopId: { $in: shopIds },
          creditUsed: { $gt: 0 },
          // A manual payment waiting for approval holds its bonus. Gateway attempts don't until they are paid:
          // abandoned ones stay pending forever.
          $or: [{ status: "paid" }, { status: "pending", method: { $in: ["manual_bkash", "manual_nagad"] } }],
        },
      },
      { $group: { _id: "$shopId", total: { $sum: "$creditUsed" } } },
    ]),
  ])
  const total = (rows: Sum[], id: Types.ObjectId) => rows.find((row) => row._id.equals(id))?.total ?? 0
  return new Map<string, ReferralBalance>(
    shopIds.map((id) => {
      const sum = total(earned, id)
      // Two gateway payments started together can both use the bonus; later bonuses then make up for it.
      return [String(id), { earned: sum, available: Math.max(0, sum - total(used, id)) }]
    })
  )
}

export async function referralBalance(shopId: Types.ObjectId): Promise<ReferralBalance> {
  return (await referralBalances([shopId])).get(String(shopId))!
}

/** The shop's own code, made the first time it is needed. */
export async function ensureReferralCode(shop: ShopDoc): Promise<string> {
  if (shop.referralCode) return shop.referralCode
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await Shop.updateOne({ _id: shop._id, referralCode: { $exists: false } }, { $set: { referralCode: randomCode(REFERRAL_CODE_LENGTH) } })
      const saved = await Shop.findById(shop._id).select("referralCode")
      if (saved?.referralCode) return saved.referralCode
    } catch (error) {
      if (!isDuplicateKey(error)) throw error
      // Another shop has this code: try a new one.
    }
  }
  throw new Error("Could not create a referral code")
}

/** The bonus a new shop gets for joining with someone's code. */
export async function giveWelcomeBonus(shopId: Types.ObjectId, fromShopId: Types.ObjectId, amount: number) {
  await addCredit(`welcome:${shopId}`, { shopId, kind: "welcome", amount, fromShopId })
}

/**
 * Gives the shop that invited `shopId` its bonus. Call after every real payment (amount above 0) of a shop:
 * only the first one adds anything, and a later one makes up for a bonus that failed to save.
 */
export async function rewardReferrer(shopId: Types.ObjectId) {
  const referral = (await Shop.findById(shopId).select("referral"))?.referral
  if (!referral || !(await Shop.exists({ _id: referral.shopId }))) return
  await addCredit(`reward:${shopId}`, { shopId: referral.shopId, kind: "reward", amount: referral.reward, fromShopId: shopId })
}

/** Saves a bonus once per `key`, however often it is called. */
async function addCredit(
  key: string,
  credit: { shopId: Types.ObjectId; kind: "reward" | "welcome"; amount: number; fromShopId: Types.ObjectId }
) {
  if (!(credit.amount > 0)) return
  try {
    await ReferralCredit.updateOne({ key }, { $setOnInsert: credit }, { upsert: true })
  } catch (error) {
    // The same bonus was saved at the same moment.
    if (!isDuplicateKey(error)) throw error
  }
}

function isDuplicateKey(error: unknown) {
  return (error as { code?: number } | null)?.code === 11000
}
