import { Suspense } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { requireAdmin } from "@/lib/auth"
import { readSupportSettings } from "@/lib/support"
import { SupportForm } from "./components/support-form"

/** /dashboard/admin/general: site-wide settings, for now our support WhatsApp numbers. */
export function GeneralPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px]" />}>
      <General />
    </Suspense>
  )
}

async function General() {
  await requireAdmin()
  const support = await readSupportSettings()
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <SupportForm initial={support} />
    </div>
  )
}
