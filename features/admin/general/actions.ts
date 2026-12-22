"use server"

import { refresh, updateTag } from "next/cache"
import { z } from "zod"
import { fail, type ActionResult } from "@/lib/action-result"
import { requireAdmin } from "@/lib/auth"
import { MAX_SUPPORT_NUMBERS, formatNumber, normalizeBdPhone } from "@/lib/constants"
import { connectDb } from "@/lib/db"
import { SiteSettings } from "@/lib/models"
import { SUPPORT_TAG } from "@/lib/support"

const supportSchema = z.object({
  whatsapp: z
    .array(z.object({ number: z.string().trim(), label: z.string().trim().max(40) }))
    .min(1)
    .max(MAX_SUPPORT_NUMBERS),
  message: z.string().trim().max(200),
})

/** Our support WhatsApp numbers (the first is the main one) and the text a chat starts with. */
export async function updateSupport(input: z.input<typeof supportSchema>): Promise<ActionResult> {
  await requireAdmin()
  const parsed = supportSchema.safeParse(input)
  if (!parsed.success) {
    return fail(`অন্তত ১টি এবং সর্বোচ্চ ${formatNumber(MAX_SUPPORT_NUMBERS)}টি নম্বর দিন। লেবেল ৪০ এবং মেসেজ ২০০ অক্ষরের মধ্যে রাখুন।`)
  }

  const whatsapp: { number: string; label: string }[] = []
  for (const [i, row] of parsed.data.whatsapp.entries()) {
    const number = normalizeBdPhone(row.number)
    if (!number) return fail(`${formatNumber(i + 1)} নম্বর সারির মোবাইল নম্বরটি সঠিক নয়।`)
    if (whatsapp.some((w) => w.number === number)) return fail("একই নম্বর দুবার দেওয়া হয়েছে।")
    whatsapp.push({ number, label: row.label })
  }

  await connectDb()
  await SiteSettings.updateOne({ key: "site" }, { $set: { support: { whatsapp, message: parsed.data.message } } }, { upsert: true })
  // Pages read the numbers from a cache (getSupportContacts); expire it so they show the new ones now.
  updateTag(SUPPORT_TAG)
  refresh()
  return { ok: true }
}
