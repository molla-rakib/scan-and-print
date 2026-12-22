"use client"

import { AnnouncementView } from "@/components/announcement-view"
import type { Announcement } from "@/lib/announcement"
import { useAnnouncementVisibility } from "../hooks/use-announcement-visibility"

/** The admin's announcement at the top of the dashboard; closing it hides it until tomorrow. */
export function AnnouncementBanner({ announcement }: { announcement: Announcement }) {
  const { visible, close } = useAnnouncementVisibility(announcement.version, announcement.endsAt)
  if (!visible) return null
  return <AnnouncementView content={announcement} onClose={close} className="animate-in duration-300 fade-in slide-in-from-top-2" />
}
