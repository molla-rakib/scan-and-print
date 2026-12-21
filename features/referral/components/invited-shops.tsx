import { TablePagination } from "@/components/table-pagination"
import { TableSearch } from "@/components/table-search"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDate, formatTaka } from "@/lib/constants"
import type { InvitedShop } from "../queries"

/** One page of the shops that joined with this shop's code, and whether each has brought its bonus. */
export function InvitedShops({ shops, total, joined, page }: { shops: InvitedShop[]; total: number; joined: number; page: number }) {
  if (joined === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">এখনো কেউ আপনার কোড দিয়ে যুক্ত হয়নি। লিংকটি শেয়ার করুন।</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <TableSearch placeholder="দোকানের নাম" />
      {shops.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">কোনো দোকান পাওয়া যায়নি।</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>দোকান</TableHead>
              <TableHead className="hidden md:table-cell">যুক্ত হয়েছে</TableHead>
              <TableHead>বোনাস</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shops.map((shop) => (
              <TableRow key={shop.id}>
                <TableCell>
                  <div className="font-medium">{shop.name}</div>
                  <div className="text-xs text-muted-foreground md:hidden">{formatDate(shop.joinedAt)}</div>
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{formatDate(shop.joinedAt)}</TableCell>
                <TableCell>
                  {shop.reward === null ? (
                    <Badge className="border-0 bg-amber-500/15 text-amber-700 dark:text-amber-400">প্রথম পেমেন্টের অপেক্ষায়</Badge>
                  ) : (
                    <Badge className="border-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">{formatTaka(shop.reward)} পেয়েছেন</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <TablePagination page={page} total={total} />
    </div>
  )
}
