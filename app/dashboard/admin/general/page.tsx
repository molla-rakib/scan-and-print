import type { Metadata } from "next"
import { GeneralPage } from "@/features/admin/general/general-page"

export const metadata: Metadata = { title: "সাধারণ · অ্যাডমিন" }

export default function Page() {
  return <GeneralPage />
}
