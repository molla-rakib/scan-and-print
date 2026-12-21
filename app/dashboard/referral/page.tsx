import type { Metadata } from "next"
import { ReferralPage } from "@/features/referral/referral-page"

export const metadata: Metadata = { title: "রেফার করুন" }

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <ReferralPage searchParams={searchParams} />
}
