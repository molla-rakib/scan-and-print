import "server-only"
import { cache } from "react"
import { getBillingSettings } from "@/lib/billing"
import { connectDb } from "@/lib/db"
import { Shop } from "@/lib/models"
import { normalizeReferralCode } from "@/lib/referral-code"

/** Who sent this invite link and what the new shop gets, or null if the code is wrong or referrals are off. */
export const getInvite = cache(async (input: string) => {
  const code = normalizeReferralCode(input)
  if (!code) return null
  await connectDb()
  const [shop, settings] = await Promise.all([Shop.findOne({ referralCode: code }).select("name"), getBillingSettings()])
  if (!shop || !settings.referral.enabled) return null
  return { code, shopName: shop.name, welcome: settings.referral.welcome }
})
