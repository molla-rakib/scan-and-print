import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { CheckIcon, GiftIcon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { formatNumber, formatTaka } from "@/lib/constants"
import { env } from "@/lib/env"
import { getInvite } from "./queries"

type Props = { params: Promise<{ code: string }> }

/**
 * /r/[code]: the invite link a shop shares. Says who invited and what the new shop gets, and leads to the
 * login. proxy.ts keeps the code in a cookie, so onboarding fills it in.
 */
export function InvitePage({ params }: Props) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <Logo />
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-md" />}>
        <Invite params={params} />
      </Suspense>
    </div>
  )
}

async function Invite({ params }: Props) {
  const { code } = await params
  await connection()
  const invite = await getInvite(code)
  const trial = `প্রথম ${formatNumber(env.trialDays)} দিন সম্পূর্ণ ফ্রি`

  const points = [
    ...(invite && invite.welcome > 0 ? [`${formatTaka(invite.welcome)} বোনাস, প্রথম পেমেন্টে ছাড় হিসেবে`] : []),
    trial,
    "গ্রাহক QR স্ক্যান করে ফাইল পাঠায়, প্রিন্ট নিজে থেকেই বের হয়",
    "বিকাশ বা ক্যাশ, টাকা সরাসরি আপনার কাছে",
  ]

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="flex flex-col items-center gap-3 text-center">
        <IconTile icon={GiftIcon} tone="rose" className="size-14 rounded-xl [&_svg]:size-7" />
        <CardTitle className="text-xl leading-snug">
          {invite ? <>{invite.shopName} আপনাকে মুদ্রণ-এ আমন্ত্রণ জানিয়েছে</> : "এই আমন্ত্রণের লিংকটি আর কাজ করছে না"}
        </CardTitle>
        <CardDescription>
          {invite ? "প্রিন্ট ও ফটোকপি দোকানের জন্য স্বয়ংক্রিয় প্রিন্টিং।" : "তবু আপনি ফ্রি ট্রায়াল দিয়ে মুদ্রণ শুরু করতে পারেন।"}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <ul className="flex flex-col gap-2.5">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <CheckIcon className="mt-1 size-4 shrink-0 text-emerald-600" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        {invite && (
          <p className="rounded-lg bg-muted px-4 py-3 text-center text-sm text-muted-foreground">
            রেফারেল কোড <span className="font-mono text-base font-semibold tracking-widest text-foreground">{invite.code}</span>
          </p>
        )}
        <div className="flex flex-col gap-2">
          <Button size="lg" className="h-11 text-base" nativeButton={false} render={<a href="/login" />}>
            ফ্রি শুরু করুন
          </Button>
          <Button size="lg" variant="ghost" nativeButton={false} render={<Link href="/" />}>
            মুদ্রণ সম্পর্কে জানুন
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
