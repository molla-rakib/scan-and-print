import { ListChecksIcon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { REFERRAL_MAX_PERCENT, formatNumber, formatTaka } from "@/lib/constants"

/** What the owner has to do and what both shops get. */
export function HowItWorks({ reward, welcome }: { reward: number; welcome: number }) {
  const steps = [
    "আপনার লিংক বা কোড অন্য প্রিন্ট বা ফটোকপি দোকানের মালিককে পাঠান।",
    welcome > 0
      ? `তিনি আপনার কোড দিয়ে নতুন দোকান খুললে সাথে সাথে ${formatTaka(welcome)} বোনাস পাবেন।`
      : "তিনি আপনার কোড দিয়ে নতুন দোকান খুলবেন।",
    `তিনি প্রথমবার সাবস্ক্রিপশনের ফি দিলে আপনি ${formatTaka(reward)} বোনাস পাবেন।`,
    `বোনাস আপনার পরের বিল থেকে নিজে থেকেই কমে যাবে। এক বিলে সর্বোচ্চ ${formatNumber(REFERRAL_MAX_PERCENT)}% ছাড়, বাকি বোনাস পরের বিলের জন্য জমা থাকবে।`,
  ]

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex items-center gap-3">
          <IconTile icon={ListChecksIcon} tone="blue" />
          <CardTitle>কীভাবে কাজ করে</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-4">
          {steps.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {formatNumber(i + 1)}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
