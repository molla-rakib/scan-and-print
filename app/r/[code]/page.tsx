import type { Metadata } from "next"
import { connection } from "next/server"
import { InvitePage } from "@/features/invite/invite-page"
import { getInvite } from "@/features/invite/queries"
import { formatTaka } from "@/lib/constants"
import { pageMetadata } from "@/lib/seo"

type Props = { params: Promise<{ code: string }> }

/** The preview WhatsApp and Messenger show when the link is shared. Personal links stay out of search. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection()
  const invite = await getInvite((await params).code)
  if (!invite) return { title: "আমন্ত্রণ", robots: { index: false } }
  const title = `${invite.shopName} আপনাকে মুদ্রণ-এ আমন্ত্রণ জানিয়েছে`
  const description = `${invite.welcome > 0 ? `${formatTaka(invite.welcome)} বোনাস ছাড় ও ` : ""}ফ্রি ট্রায়াল দিয়ে আপনার প্রিন্ট দোকান অটোমেটিক করুন।`
  return { ...pageMetadata(`/r/${invite.code}`, title, description), robots: { index: false } }
}

export default function Page({ params }: Props) {
  return <InvitePage params={params} />
}
