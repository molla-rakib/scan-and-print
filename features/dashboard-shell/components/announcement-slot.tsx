import { connection } from "next/server"
import { getAnnouncement } from "@/lib/announcement"
import { AnnouncementBanner } from "./announcement-banner"

/** Streams the admin's announcement (if any) into the dashboard shell. No database during the build. */
export async function AnnouncementSlot() {
  await connection()
  const announcement = await getAnnouncement()
  return announcement ? <AnnouncementBanner key={announcement.version} announcement={announcement} /> : null
}
