import { Suspense } from "react"
import { requireAdmin } from "@/lib/auth"
import { connectDb } from "@/lib/db"
import { countPendingManualPayments } from "../queries"
import { PaymentsTabs } from "./components/payments-tabs"

/** Shell of /dashboard/admin/payments and /history: the two tabs above the table. */
export function PaymentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<PaymentsTabs pending={0} />}>
        <TabsWithCount />
      </Suspense>
      {children}
    </>
  )
}

async function TabsWithCount() {
  await requireAdmin()
  await connectDb()
  return <PaymentsTabs pending={await countPendingManualPayments()} />
}
