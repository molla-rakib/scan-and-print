import { Suspense } from "react"
import { GiftIcon, StoreIcon, TrendingUpIcon, UsersIcon, WalletIcon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { PageHeader } from "@/components/page-header"
import { StatCard } from "@/components/stat-card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { requireShop } from "@/lib/auth"
import { formatNumber, formatTaka } from "@/lib/constants"
import { readListParams } from "@/lib/list-params"
import { HowItWorks } from "./components/how-it-works"
import { InvitedShops } from "./components/invited-shops"
import { ShareCard } from "./components/share-card"
import { getReferralData } from "./queries"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** /dashboard/referral: the shop's invite link and code, its bonus balance and the shops it invited. */
export function ReferralPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageHeader title="রেফার করুন, ছাড় নিন" description="অন্য দোকানকে মুদ্রণ-এ আনুন, আপনার পরের বিলে ছাড় পান।" icon={GiftIcon} tone="rose" />
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <Referral searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function Referral({ searchParams }: { searchParams: SearchParams }) {
  const [{ shop }, list] = await Promise.all([requireShop(), searchParams.then((params) => readListParams(params))])
  const { program, code, url, balance, joined, invited, total } = await getReferralData(shop, list)

  return (
    <>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <StatCard label="জমা বোনাস" value={formatTaka(balance.available)} icon={WalletIcon} tone="emerald" />
        <StatCard label="মোট পেয়েছেন" value={formatTaka(balance.earned)} icon={TrendingUpIcon} tone="amber" />
        <StatCard label="যুক্ত হওয়া দোকান" value={formatNumber(joined)} icon={UsersIcon} tone="violet" />
      </div>

      {program.enabled ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <ShareCard code={code} url={url} welcome={program.welcome} />
          <HowItWorks reward={program.reward} welcome={program.welcome} />
        </div>
      ) : (
        <Alert>
          <AlertDescription>রেফারেল বোনাস এখন বন্ধ আছে। আপনার জমা বোনাস আগের মতোই পরের বিলে ব্যবহার হবে।</AlertDescription>
        </Alert>
      )}

      <Card className="min-w-0">
        <CardHeader>
          <div className="flex items-center gap-3">
            <IconTile icon={StoreIcon} tone="violet" />
            <CardTitle>আপনার আনা দোকান</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <InvitedShops shops={invited} total={total} joined={joined} page={list.page} />
        </CardContent>
      </Card>
    </>
  )
}
