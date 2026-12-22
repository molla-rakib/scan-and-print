"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ClockIcon, ReceiptTextIcon } from "lucide-react"
import { formatNumber } from "@/lib/constants"
import { cn } from "@/lib/utils"

/** Switch between the payments waiting for approval and the payment history; `pending` is shown as a count. */
export function PaymentsTabs({ pending }: { pending: number }) {
  const pathname = usePathname()
  const tabs = [
    { href: "/dashboard/admin/payments", label: "যাচাইয়ের অপেক্ষায়", icon: ClockIcon, count: pending },
    { href: "/dashboard/admin/payments/history", label: "সাম্প্রতিক পেমেন্ট", icon: ReceiptTextIcon, count: 0 },
  ]
  return (
    <nav aria-label="পেমেন্ট" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1 [scrollbar-width:none]">
      {tabs.map(({ href, label, icon: Icon, count }) => {
        const active = pathname === href
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors",
              active ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" />
            {label}
            {!!count && (
              <span className="rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-white tabular-nums">{formatNumber(count)}</span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
