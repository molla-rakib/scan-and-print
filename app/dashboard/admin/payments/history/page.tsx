import type { Metadata } from "next"
import { PaymentHistoryPage } from "@/features/admin/payments/payment-history-page"

export const metadata: Metadata = { title: "সাম্প্রতিক পেমেন্ট · অ্যাডমিন" }

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <PaymentHistoryPage searchParams={searchParams} />
}
