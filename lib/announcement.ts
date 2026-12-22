import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import type { AnnouncementTone } from "@/lib/constants"
import { connectDb } from "@/lib/db"
import { SiteSettings } from "@/lib/models"

/** Cache tag of getAnnouncement(); the admin's save expires it with updateTag. */
export const ANNOUNCEMENT_TAG = "announcement"

/** What the banner needs. Dates are ISO strings so it can go to a client component. */
export type Announcement = {
  version: string
  tone: AnnouncementTone
  title: string
  message: string
  linkUrl: string
  linkLabel: string
  endsAt: string | null
}

/** The saved announcement as the admin form edits it, switched on or not. */
export async function readAnnouncementSettings() {
  await connectDb()
  const doc = await SiteSettings.findOne({ key: "site" }, { announcement: 1 }).lean()
  const a = doc?.announcement
  return {
    enabled: a?.enabled ?? false,
    tone: (a?.tone ?? "info") as AnnouncementTone,
    title: a?.title ?? "",
    message: a?.message ?? "",
    linkUrl: a?.linkUrl ?? "",
    linkLabel: a?.linkLabel ?? "",
    endsAt: a?.endsAt ?? null,
    version: a?.version ?? null,
  }
}

/**
 * The announcement to show, or null when it is off. Cached until the admin saves; the end date is checked by
 * the banner in the browser (no clock reads in a cached function). Call it only after `await connection()`.
 */
export async function getAnnouncement(): Promise<Announcement | null> {
  "use cache"
  cacheTag(ANNOUNCEMENT_TAG)
  cacheLife("max")
  const a = await readAnnouncementSettings()
  if (!a.enabled || !a.message || !a.version) return null
  return {
    version: a.version.toISOString(),
    tone: a.tone,
    title: a.title,
    message: a.message,
    linkUrl: a.linkUrl,
    linkLabel: a.linkLabel,
    endsAt: a.endsAt ? a.endsAt.toISOString() : null,
  }
}
