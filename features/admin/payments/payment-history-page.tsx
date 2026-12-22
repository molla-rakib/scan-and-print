import { Suspense } from "react"
import { ReceiptTextIcon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { TablePagination } from "@/components/table-pagination"
import { TableSearch } from "@/components/table-search"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { requireAdmin } from "@/lib/auth"
import { connectDb } from "@/lib/db"
import { readListParams } from "@/lib/list-params"
import { PaymentHistoryTable } from "./components/payment-history-table"
import { SEARCH_PLACEHOLDER } from "./constants"
import { loadPaymentHistory } from "./queries"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** /dashboard/admin/payments/history: every subscription payment (`?hq=&hpage=`), each can be deleted. */
export function PaymentHistoryPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <History searchParams={searchParams} />
    </Suspense>
  )
}

async function History({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  await connectDb()
  const list = readListParams(await searchParams, "h")
  const { rows, total, shopName } = await loadPaymentHistory(list)

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex items-center gap-3">
          <IconTile icon={ReceiptTextIcon} tone="violet" />
          <div>
            <CardTitle>সাম্প্রতিক পেমেন্ট</CardTitle>
            <CardDescription>দোকানগুলোর সব সাবস্ক্রিপশন পেমেন্ট, নতুনগুলো আগে।</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {total === 0 && !list.q ? (
          <p className="py-6 text-center text-sm text-muted-foreground">এখনো কোনো পেমেন্ট নেই।</p>
        ) : (
          <>
            <TableSearch prefix="h" placeholder={SEARCH_PLACEHOLDER} />
            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">কোনো পেমেন্ট মেলেনি।</p>
            ) : (
              <PaymentHistoryTable rows={rows} shopName={shopName} />
            )}
            <TablePagination prefix="h" page={list.page} total={total} />
          </>
        )}
      </CardContent>
    </Card>
  )
}
