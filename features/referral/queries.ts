import "server-only"
import { getBillingSettings } from "@/lib/billing"
import { env } from "@/lib/env"
import { containsRegex, type ListParams } from "@/lib/list-params"
import { ReferralCredit, Shop, type ShopDoc } from "@/lib/models"
import { ensureReferralCode, referralBalance } from "@/lib/referral"

/**
 * Everything the referral page shows: the shop's code and invite link, today's bonuses, its balance, and one
 * page of the shops it invited (searched by name) with the bonus each one brought, if it has paid already.
 */
export async function getReferralData(shop: ShopDoc, { q, skip, limit }: ListParams) {
  const search = containsRegex(q)
  const invitedFilter = { "referral.shopId": shop._id }
  const listFilter = { ...invitedFilter, ...(search ? { name: search } : {}) }

  const [settings, code, balance, joined, shops, total] = await Promise.all([
    getBillingSettings(),
    ensureReferralCode(shop),
    referralBalance(shop._id),
    Shop.countDocuments(invitedFilter),
    Shop.find(listFilter).select("name createdAt").sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
    Shop.countDocuments(listFilter),
  ])
  const rewards = await ReferralCredit.find({ shopId: shop._id, kind: "reward", fromShopId: { $in: shops.map((s) => s._id) } })

  return {
    program: { enabled: settings.referral.enabled, reward: settings.referral.reward, welcome: settings.referral.welcome },
    code,
    url: `${env.appUrl}/r/${code}`,
    balance,
    joined,
    total,
    invited: shops.map((s) => ({
      id: String(s._id),
      name: s.name,
      joinedAt: s.createdAt,
      /** Bonus received for this shop, or null while it hasn't paid yet. */
      reward: rewards.find((r) => r.fromShopId.equals(s._id))?.amount ?? null,
    })),
  }
}

export type InvitedShop = Awaited<ReturnType<typeof getReferralData>>["invited"][number]
