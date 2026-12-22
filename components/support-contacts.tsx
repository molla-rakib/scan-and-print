import { Suspense } from "react"
import { connection } from "next/server"
import { getSupportContacts, type SupportContacts } from "@/lib/support"

/**
 * Renders `children` with our WhatsApp numbers (Admin → সাধারণ). Public pages are prerendered without a
 * database, so the numbers stream in at request time and `fallback` shows in the static shell meanwhile.
 */
export function WithSupportContacts({
  children,
  fallback = null,
}: {
  children: (contacts: SupportContacts) => React.ReactNode
  fallback?: React.ReactNode
}) {
  return (
    <Suspense fallback={fallback}>
      <Load>{children}</Load>
    </Suspense>
  )
}

async function Load({ children }: { children: (contacts: SupportContacts) => React.ReactNode }) {
  await connection()
  return children(await getSupportContacts())
}
