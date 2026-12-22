import type { Metadata } from "next"
import { ErrorsPage } from "@/features/admin/errors/errors-page"

export const metadata: Metadata = { title: "এরর · অ্যাডমিন" }

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <ErrorsPage searchParams={searchParams} />
}
