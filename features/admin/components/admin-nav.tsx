"use client"

import { BugIcon, ReceiptTextIcon, SettingsIcon, SlidersHorizontalIcon, StoreIcon } from "lucide-react"
import { PageTabs } from "@/components/page-tabs"

/**
 * Tabs between the admin pages. The payments tab shows how many manual payments wait for approval, the
 * errors tab how many different server errors happened in the last 24 hours.
 */
export function AdminNav({ pending, errors }: { pending: number; errors: number }) {
  return (
    <PageTabs
      label="অ্যাডমিন"
      tabs={[
        { href: "/dashboard/admin", label: "দোকান", icon: StoreIcon },
        { href: "/dashboard/admin/payments", label: "পেমেন্ট", icon: ReceiptTextIcon, count: pending },
        { href: "/dashboard/admin/payment-setup", label: "পেমেন্ট সেটআপ", icon: SettingsIcon },
        { href: "/dashboard/admin/general", label: "সাধারণ", icon: SlidersHorizontalIcon },
        { href: "/dashboard/admin/errors", label: "এরর", icon: BugIcon, count: errors },
      ]}
    />
  )
}
