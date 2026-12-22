import { Suspense } from "react"
import { BugIcon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { TablePagination } from "@/components/table-pagination"
import { TableSearch } from "@/components/table-search"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { requireAdmin } from "@/lib/auth"
import { formatNumber } from "@/lib/constants"
import { connectDb } from "@/lib/db"
import { ERROR_LOG_DAYS } from "@/lib/error-log"
import { readListParams } from "@/lib/list-params"
import { ServerErrorsTable } from "./components/server-errors-table"
import { loadServerErrors } from "./queries"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** /dashboard/admin/errors: unexpected server errors (`?q=&page=`), one row per error, most recent first. */
export function ErrorsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Errors searchParams={searchParams} />
    </Suspense>
  )
}

async function Errors({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  await connectDb()
  const list = readListParams(await searchParams)
  const { rows, total } = await loadServerErrors(list)

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex items-center gap-3">
          <IconTile icon={BugIcon} tone="rose" />
          <div>
            <CardTitle>সার্ভার এরর</CardTitle>
            <CardDescription>
              ওয়েবসাইটে যেসব অপ্রত্যাশিত এরর হয়েছে, সাম্প্রতিকগুলো আগে। একই এরর একবারই দেখায়, সাথে কতবার হয়েছে; শেষবার
              হওয়ার {formatNumber(ERROR_LOG_DAYS)} দিন পর নিজে থেকে মুছে যায়। ঠিক করার পর মুছে দিন: আবার হলে আবার দেখাবে।
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {total === 0 && !list.q ? (
          <p className="py-6 text-center text-sm text-muted-foreground">কোনো এরর নেই।</p>
        ) : (
          <>
            <TableSearch placeholder="এরর, রাউট বা পাথ খুঁজুন" />
            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">কোনো এরর মেলেনি।</p>
            ) : (
              <ServerErrorsTable rows={rows} />
            )}
            <TablePagination page={list.page} total={total} />
          </>
        )}
      </CardContent>
    </Card>
  )
}
