import Link from "next/link"
import { ArrowRightIcon, MegaphoneIcon, PartyPopperIcon, SirenIcon, TriangleAlertIcon, XIcon, type LucideIcon } from "lucide-react"
import type { AnnouncementTone } from "@/lib/constants"
import { cn } from "@/lib/utils"

const TONES: Record<AnnouncementTone, { icon: LucideIcon; bar: string; tile: string; button: string; close: string }> = {
  info: {
    icon: MegaphoneIcon,
    bar: "border-blue-200 from-blue-50 via-indigo-50 to-sky-50 text-blue-950 dark:border-blue-900 dark:from-blue-950 dark:via-indigo-950 dark:to-sky-950 dark:text-blue-50",
    tile: "bg-gradient-to-br from-blue-500 to-indigo-600 shadow-blue-500/30",
    button: "bg-blue-600 hover:bg-blue-700",
    close: "hover:bg-blue-200/60 dark:hover:bg-blue-900/60",
  },
  success: {
    icon: PartyPopperIcon,
    bar: "border-emerald-200 from-emerald-50 via-teal-50 to-green-50 text-emerald-950 dark:border-emerald-900 dark:from-emerald-950 dark:via-teal-950 dark:to-green-950 dark:text-emerald-50",
    tile: "bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-500/30",
    button: "bg-emerald-600 hover:bg-emerald-700",
    close: "hover:bg-emerald-200/60 dark:hover:bg-emerald-900/60",
  },
  warning: {
    icon: TriangleAlertIcon,
    bar: "border-amber-200 from-amber-50 via-yellow-50 to-orange-50 text-amber-950 dark:border-amber-900 dark:from-amber-950 dark:via-yellow-950 dark:to-orange-950 dark:text-amber-50",
    tile: "bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-500/30",
    button: "bg-amber-600 hover:bg-amber-700",
    close: "hover:bg-amber-200/60 dark:hover:bg-amber-900/60",
  },
  urgent: {
    icon: SirenIcon,
    bar: "border-rose-200 from-rose-50 via-red-50 to-pink-50 text-rose-950 dark:border-rose-900 dark:from-rose-950 dark:via-red-950 dark:to-pink-950 dark:text-rose-50",
    tile: "bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-500/30",
    button: "bg-rose-600 hover:bg-rose-700",
    close: "hover:bg-rose-200/60 dark:hover:bg-rose-900/60",
  },
}

export type AnnouncementContent = { tone: AnnouncementTone; title: string; message: string; linkUrl: string; linkLabel: string }

/**
 * The look of the admin's announcement: a tinted full-width bar with an icon, the text, an optional button
 * and a close button. Used by the dashboard banner and the preview in Admin → সাধারণ.
 */
export function AnnouncementView({ content, onClose, className }: { content: AnnouncementContent; onClose?: () => void; className?: string }) {
  const tone = TONES[content.tone]
  const Icon = tone.icon
  const external = content.linkUrl.startsWith("https://")

  return (
    <div role="status" className={cn("relative border-b bg-gradient-to-r px-4 py-3 sm:px-6 lg:px-8", tone.bar, className)}>
      <div className="flex flex-col gap-3 pr-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl text-white shadow-md", tone.tile)}>
            <Icon className="size-6" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5 text-sm">
            {content.title && <span className="font-semibold">{content.title}</span>}
            <span className="whitespace-pre-line opacity-90">{content.message}</span>
          </div>
        </div>
        {content.linkUrl && content.linkLabel && (
          <Link
            href={content.linkUrl}
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className={cn(
              "ml-[3.875rem] inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-md px-4 text-sm font-semibold text-white shadow-sm transition-colors sm:ml-0 sm:self-auto",
              tone.button
            )}
          >
            {content.linkLabel} <ArrowRightIcon className="size-4" />
          </Link>
        )}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="ঘোষণাটি বন্ধ করুন"
          className={cn("absolute top-2.5 right-2.5 flex size-8 items-center justify-center rounded-md opacity-70 transition hover:opacity-100 sm:top-1/2 sm:-translate-y-1/2", tone.close)}
        >
          <XIcon className="size-4" />
        </button>
      )}
    </div>
  )
}
