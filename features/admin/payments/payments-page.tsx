import { Suspense } from "react"
import { ClockIcon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { TablePagination } from "@/components/table-pagination"
import { TableSearch } from "@/components/table-search"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { requireAdmin } from "@/lib/auth"
import { connectDb } from "@/lib/db"
import { readListParams } from "@/lib/list-params"
import { PendingPaymentsTable } from "./components/pending-payments-table"
import { SEARCH_PLACEHOLDER } from "./constants"
import { loadWaitingPayments } from "./queries"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** /dashboard/admin/payments: manual payments to approve (`?pq=&ppage=`). The history is the next tab. */
export function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Waiting searchParams={searchParams} />
    </Suspense>
  )
}

async function Waiting({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  await connectDb()
  const list = readListParams(await searchParams, "p")
  const { rows, total, shopName } = await loadWaitingPayments(list)

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex items-center gap-3">
          <IconTile icon={ClockIcon} tone="amber" />
          <div>
            <CardTitle>যাচাইয়ের অপেক্ষায়</CardTitle>
            <CardDescription>আমাদের বিকাশ/নগদ অ্যাকাউন্টে টাকা এসেছে কিনা দেখে Approve করুন।</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {total === 0 && !list.q ? (
          <p className="py-6 text-center text-sm text-muted-foreground">কোনো পেমেন্ট অপেক্ষায় নেই।</p>
        ) : (
          <>
            <TableSearch prefix="p" placeholder={SEARCH_PLACEHOLDER} />
            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">কোনো পেমেন্ট মেলেনি।</p>
            ) : (
              <PendingPaymentsTable rows={rows} shopName={shopName} />
            )}
            <TablePagination prefix="p" page={list.page} total={total} />
          </>
        )}
      </CardContent>
    </Card>
  )
}
