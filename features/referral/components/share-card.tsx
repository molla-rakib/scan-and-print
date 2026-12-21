"use client"

import { CopyIcon, Share2Icon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { WhatsAppIcon } from "@/components/whatsapp-icon"
import { useShareReferral } from "../hooks/use-share-referral"

/** The shop's referral code and invite link, with copy, WhatsApp and share buttons. */
export function ShareCard({ code, url, welcome }: { code: string; url: string; welcome: number }) {
  const { copyCode, copyLink, share, whatsAppUrl } = useShareReferral({ code, url, welcome })

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex items-center gap-3">
          <IconTile icon={Share2Icon} tone="rose" />
          <div>
            <CardTitle>আপনার লিংক ও কোড</CardTitle>
            <CardDescription>লিংকে ঢুকে দোকান খুললে কোড নিজে থেকেই বসে যাবে।</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <button
          type="button"
          onClick={copyCode}
          aria-label="কোড কপি করুন"
          className="flex items-center justify-center gap-3 rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 px-4 py-5 hover:bg-primary/10"
        >
          <span className="font-mono text-3xl font-bold tracking-[0.2em] text-primary">{code}</span>
          <CopyIcon className="size-5 text-muted-foreground" />
        </button>
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 py-1.5 pr-1.5 pl-3">
          <span className="min-w-0 flex-1 truncate text-sm">{url}</span>
          <Button type="button" size="sm" variant="outline" onClick={copyLink}>
            <CopyIcon /> কপি
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            size="lg"
            className="bg-emerald-600 text-white hover:bg-emerald-700"
            nativeButton={false}
            render={<a href={whatsAppUrl} target="_blank" rel="noopener noreferrer" />}
          >
            <WhatsAppIcon className="size-5" /> WhatsApp-এ পাঠান
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={share}>
            <Share2Icon /> শেয়ার করুন
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
