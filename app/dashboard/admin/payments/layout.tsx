import { PaymentsLayout } from "@/features/admin/payments/payments-layout"

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PaymentsLayout>{children}</PaymentsLayout>
}
