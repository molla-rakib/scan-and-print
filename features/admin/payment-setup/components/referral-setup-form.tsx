"use client"

import { GiftIcon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { MasterSwitch } from "@/components/master-switch"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useReferralSetupForm, type ReferralInitial } from "../hooks/use-referral-setup-form"
import { SetupFooter } from "./setup-fields"

/** Referral bonuses: on/off, and what the inviting shop and the new shop get. */
export function ReferralSetupForm({ initial }: { initial: ReferralInitial }) {
  const { form, set, pending, submit, dirtySwitch } = useReferralSetupForm(initial)

  return (
    <Card>
      <form className="contents" onSubmit={submit}>
        <CardHeader>
          <div className="flex items-center gap-3">
            <IconTile icon={GiftIcon} tone="rose" />
            <div>
              <CardTitle>রেফারেল বোনাস</CardTitle>
              <CardDescription>দোকানদার কোড শেয়ার করে নতুন দোকান আনলে সাবস্ক্রিপশনে ছাড় পাবেন।</CardDescription>
            </div>
          </div>
          <CardAction className="self-center">
            <MasterSwitch checked={form.enabled} onCheckedChange={(enabled) => set({ enabled })} label="রেফারেল বোনাস" />
          </CardAction>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="referral-reward">যে দোকান রেফার করে (টাকা)</FieldLabel>
              <Input id="referral-reward" type="number" min={0} max={10000} required value={form.reward} onChange={(e) => set({ reward: e.target.value })} />
              <FieldDescription>নতুন দোকান প্রথমবার ফি দিলে পাবে।</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="referral-welcome">নতুন দোকান (টাকা)</FieldLabel>
              <Input id="referral-welcome" type="number" min={0} max={10000} required value={form.welcome} onChange={(e) => set({ welcome: e.target.value })} />
              <FieldDescription>কোড দিয়ে দোকান খুললেই পাবে, প্রথম পেমেন্টে ছাড় হবে।</FieldDescription>
            </Field>
          </div>
        </CardContent>
        <SetupFooter pending={pending} dirtySwitch={dirtySwitch} />
      </form>
    </Card>
  )
}
