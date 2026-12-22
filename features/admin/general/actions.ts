"use server"

import { refresh, updateTag } from "next/cache"
import { z } from "zod"
import { fail, type ActionResult } from "@/lib/action-result"
import { requireAdmin } from "@/lib/auth"
import { ANNOUNCEMENT_TAG, readAnnouncementSettings } from "@/lib/announcement"
import {
  ANNOUNCEMENT_MESSAGE_MAX,
  ANNOUNCEMENT_TITLE_MAX,
  ANNOUNCEMENT_TONES,
  MAX_SUPPORT_NUMBERS,
  formatNumber,
  normalizeBdPhone,
} from "@/lib/constants"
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

const announcementSchema = z.object({
  enabled: z.boolean(),
  tone: z.enum(ANNOUNCEMENT_TONES),
  title: z.string().trim().max(ANNOUNCEMENT_TITLE_MAX),
  message: z.string().trim().max(ANNOUNCEMENT_MESSAGE_MAX),
  linkUrl: z.string().trim().max(500),
  linkLabel: z.string().trim().max(30),
  // "YYYY-MM-DD" in Dhaka, or "" for no end date.
  endsOn: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
})

/** The dashboard banner for every shop owner. A changed text (or switching it on) shows again to all. */
export async function updateAnnouncement(input: z.input<typeof announcementSchema>): Promise<ActionResult> {
  await requireAdmin()
  const parsed = announcementSchema.safeParse(input)
  if (!parsed.success) {
    return fail(`শিরোনাম ${formatNumber(ANNOUNCEMENT_TITLE_MAX)}, মেসেজ ${formatNumber(ANNOUNCEMENT_MESSAGE_MAX)} আর বাটনের লেখা ৩০ অক্ষরের মধ্যে রাখুন।`)
  }
  const { enabled, tone, title, message, linkUrl, linkLabel, endsOn } = parsed.data
  if (enabled && !message) return fail("চালু করতে ঘোষণার মেসেজ লিখুন।")
  if (linkUrl && !(/^\/(?!\/)/.test(linkUrl) || /^https:\/\/\S+$/.test(linkUrl))) {
    return fail("লিংক / দিয়ে (যেমন /dashboard/billing) অথবা https:// দিয়ে শুরু করুন।")
  }
  if (Boolean(linkUrl) !== Boolean(linkLabel)) return fail("বাটন দেখাতে লিংক আর বাটনের লেখা দুটোই দিন, না চাইলে দুটোই খালি রাখুন।")
  const endsAt = endsOn ? new Date(`${endsOn}T23:59:59.999+06:00`) : null
  if (endsAt && Number.isNaN(endsAt.getTime())) return fail("শেষ তারিখটি সঠিক নয়।")
  if (enabled && endsAt && endsAt.getTime() < Date.now()) return fail("শেষ তারিখ আজ বা পরের কোনো দিন দিন।")

  const saved = await readAnnouncementSettings()
  const changed =
    !saved.version ||
    (enabled && !saved.enabled) ||
    tone !== saved.tone ||
    title !== saved.title ||
    message !== saved.message ||
    linkUrl !== saved.linkUrl ||
    linkLabel !== saved.linkLabel ||
    (endsAt?.getTime() ?? null) !== (saved.endsAt?.getTime() ?? null)
  const version = changed ? new Date() : saved.version

  await SiteSettings.updateOne(
    { key: "site" },
    { $set: { announcement: { enabled, tone, title, message, linkUrl, linkLabel, endsAt, version } } },
    { upsert: true }
  )
  updateTag(ANNOUNCEMENT_TAG)
  refresh()
  return { ok: true }
}
