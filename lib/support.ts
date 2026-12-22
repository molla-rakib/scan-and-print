import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import { DEFAULT_SUPPORT_MESSAGE, DEFAULT_SUPPORT_WHATSAPP, formatWhatsApp, whatsAppHref } from "@/lib/constants"
import { connectDb } from "@/lib/db"
import { SiteSettings } from "@/lib/models"

/** Cache tag of getSupportContacts(); the admin's save expires it with updateTag. */
export const SUPPORT_TAG = "support-contacts"

export type SupportNumber = { number: string; label: string; display: string; href: string }
export type SupportContacts = { main: SupportNumber; all: SupportNumber[] }
export type SupportSettings = { whatsapp: { number: string; label: string }[]; message: string }

/** The saved support settings, or the defaults while nothing is saved. */
export async function readSupportSettings(): Promise<SupportSettings> {
  await connectDb()
  const doc = await SiteSettings.findOne({ key: "site" }, { support: 1 }).lean()
  const whatsapp = (doc?.support?.whatsapp ?? []).map(({ number, label }) => ({ number, label: label ?? "" }))
  return {
    whatsapp: whatsapp.length ? whatsapp : [{ number: DEFAULT_SUPPORT_WHATSAPP, label: "" }],
    message: doc?.support?.message ?? DEFAULT_SUPPORT_MESSAGE,
  }
}

/**
 * Our WhatsApp numbers with ready links, cached until the admin saves new ones. Call it only after
 * `await connection()` (see components/support-contacts.tsx): there is no database during the build.
 */
export async function getSupportContacts(): Promise<SupportContacts> {
  "use cache"
  cacheTag(SUPPORT_TAG)
  cacheLife("max")
  const { whatsapp, message } = await readSupportSettings()
  const all = whatsapp.map(({ number, label }) => ({ number, label, display: formatWhatsApp(number), href: whatsAppHref(number, message) }))
  return { main: all[0], all }
}
