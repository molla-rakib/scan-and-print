import { Suspense } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { readAnnouncementSettings } from "@/lib/announcement"
import { requireAdmin } from "@/lib/auth"
import { dhakaDay } from "@/lib/constants"
import { readSupportSettings } from "@/lib/support"
import { AnnouncementForm } from "./components/announcement-form"
import { SupportForm } from "./components/support-form"

/** /dashboard/admin/general: site-wide settings: the dashboard announcement and our support WhatsApp numbers. */
export function GeneralPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px]" />}>
      <General />
    </Suspense>
  )
}

async function General() {
  await requireAdmin()
  const [announcement, support] = await Promise.all([readAnnouncementSettings(), readSupportSettings()])
  const { enabled, tone, title, message, linkUrl, linkLabel, endsAt } = announcement
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <AnnouncementForm initial={{ enabled, tone, title, message, linkUrl, linkLabel, endsOn: endsAt ? dhakaDay(endsAt) : "" }} />
      <SupportForm initial={support} />
    </div>
  )
}
