"use server"

import { refresh } from "next/cache"
import { cookies } from "next/headers"
import { z } from "zod"
import { fail, type ActionResult } from "@/lib/action-result"
import { requireUser } from "@/lib/auth"
import { getBillingSettings } from "@/lib/billing"
import { MAX_BILLING_DEVICES } from "@/lib/constants"
import { connectDb } from "@/lib/db"
import { env } from "@/lib/env"
import { Shop } from "@/lib/models"
import { giveWelcomeBonus } from "@/lib/referral"
import { REFERRAL_COOKIE, normalizeReferralCode } from "@/lib/referral-code"
import { firstError, profileSchema, slugTaken } from "@/lib/shop-profile"

// Onboarding also asks how many devices (printers / copiers) the shop will connect; the trial starts with that limit.
const newShopSchema = profileSchema.extend({
  devices: z.number().int().min(1).max(MAX_BILLING_DEVICES),
  // The code of the shop that invited this one; empty for none.
  referralCode: z.string().trim().max(20),
})

/** Who invited the new shop, and the bonuses that apply today. */
async function findReferrer(input: string) {
  const { enabled, reward, welcome } = (await getBillingSettings()).referral
  if (!enabled) return fail("রেফারেল বোনাস এখন বন্ধ আছে। কোডটি মুছে আবার চেষ্টা করুন।")
  const code = normalizeReferralCode(input)
  const referrer = code ? await Shop.findOne({ referralCode: code }).select("_id") : null
  if (!referrer) return fail("রেফারেল কোডটি সঠিক নয়। ঠিক করে লিখুন, অথবা ঘরটি খালি রাখুন।")
  return { ok: true as const, shopId: referrer._id, reward, welcome }
}

export async function createShop(input: z.input<typeof newShopSchema>): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = newShopSchema.safeParse(input)
  if (!parsed.success) return fail(firstError(parsed.error))

  await connectDb()
  // The client navigates to the dashboard on success (a redirect here would surface as an error in useAction).
  if (await Shop.exists({ ownerId: user.id })) {
    refresh()
    return { ok: true }
  }
  if (await slugTaken(parsed.data.slug)) return fail("এই লিংকটি আগেই নেওয়া হয়েছে।")

  const { devices, referralCode, ...profile } = parsed.data
  const referrer = referralCode ? await findReferrer(referralCode) : null
  if (referrer && !referrer.ok) return referrer

  let shop
  try {
    shop = await Shop.create({
      ...profile,
      ownerId: user.id,
      deviceLimit: devices,
      paidUntil: new Date(Date.now() + env.trialDays * 24 * 60 * 60 * 1000),
      ...(referrer ? { referral: { shopId: referrer.shopId, reward: referrer.reward } } : {}),
    })
  } catch (error) {
    // The slug is unique: a second click while the first was saving lands here, after the shop was made.
    if ((error as { code?: number }).code !== 11000) throw error
    if (await Shop.exists({ ownerId: user.id })) {
      refresh()
      return { ok: true }
    }
    return fail("এই লিংকটি আগেই নেওয়া হয়েছে।")
  }
  if (referrer) {
    // The shop exists now, so a failure here must not send the owner back to the form.
    await giveWelcomeBonus(shop._id, referrer.shopId, referrer.welcome).catch((error) =>
      console.error("Could not give the welcome bonus", shop.id, error)
    )
  }
  ;(await cookies()).delete(REFERRAL_COOKIE)
  // Pages the browser cached while there was no shop (they redirect to /onboarding) must not be reused.
  refresh()
  return { ok: true }
}
