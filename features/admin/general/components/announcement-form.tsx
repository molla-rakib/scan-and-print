"use client"

import { CircleCheckIcon, EyeOffIcon, MegaphoneIcon } from "lucide-react"
import { AnnouncementView } from "@/components/announcement-view"
import { IconTile } from "@/components/icon-tile"
import { MasterSwitch } from "@/components/master-switch"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  ANNOUNCEMENT_MESSAGE_MAX,
  ANNOUNCEMENT_TITLE_MAX,
  ANNOUNCEMENT_TONES,
  ANNOUNCEMENT_TONE_LABELS,
  formatNumber,
  type AnnouncementTone,
} from "@/lib/constants"
import { cn } from "@/lib/utils"
import { useAnnouncementForm, type AnnouncementInitial } from "../hooks/use-announcement-form"

const DOT: Record<AnnouncementTone, string> = {
  info: "bg-blue-500",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  urgent: "bg-rose-500",
}

/** The banner every shop owner sees at the top of the dashboard, with a live preview. */
export function AnnouncementForm({ initial }: { initial: AnnouncementInitial }) {
  const { form, set, pending, submit, live, dirtySwitch } = useAnnouncementForm(initial)

  return (
    <Card className="xl:col-span-2">
      <form className="contents" onSubmit={submit}>
        <CardHeader>
          <div className="flex items-center gap-3">
            <IconTile icon={MegaphoneIcon} tone="violet" />
            <div>
              <CardTitle>ঘোষণা</CardTitle>
              <CardDescription>
                সব দোকানদারের ড্যাশবোর্ডের উপরে ব্যানারে দেখাবে। কেউ বন্ধ করলে সেদিনের মতো লুকাবে, পরের দিন আবার দেখাবে।
              </CardDescription>
            </div>
          </div>
          <CardAction className="self-center">
            <MasterSwitch checked={form.enabled} onCheckedChange={(enabled) => set({ enabled })} label="ঘোষণা" />
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {live ? (
            <Alert className="border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-50">
              <CircleCheckIcon className="text-emerald-600" />
              <AlertTitle>ঘোষণা চালু আছে</AlertTitle>
              <AlertDescription className="text-emerald-900 dark:text-emerald-100">
                সব দোকানদার আর আপনিও ড্যাশবোর্ডের একদম উপরে এটি দেখছেন। ✕ চাপলে সেই ব্রাউজারে সেদিনের মতো লুকায়।
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-50">
              <EyeOffIcon className="text-amber-600" />
              <AlertTitle>ঘোষণা এখন বন্ধ, কেউ দেখছেন না</AlertTitle>
              <AlertDescription className="text-amber-900 dark:text-amber-100">
                দেখাতে উপরের ডান দিকের সুইচটি &quot;চালু&quot; করে নিচে Save চাপুন।
              </AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel>রঙ</FieldLabel>
            <RadioGroup
              value={form.tone}
              onValueChange={(tone) => set({ tone: tone as AnnouncementTone })}
              className="grid-cols-2 sm:grid-cols-4"
              aria-label="ঘোষণার রঙ"
            >
              {ANNOUNCEMENT_TONES.map((tone) => (
                <label
                  key={tone}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors hover:bg-muted",
                    form.tone === tone && "border-primary bg-primary/5"
                  )}
                >
                  <RadioGroupItem value={tone} />
                  <span className={cn("size-3 rounded-full", DOT[tone])} />
                  {ANNOUNCEMENT_TONE_LABELS[tone]}
                </label>
              ))}
            </RadioGroup>
          </Field>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="announcement-title">শিরোনাম (ঐচ্ছিক)</FieldLabel>
                <Input
                  id="announcement-title"
                  maxLength={ANNOUNCEMENT_TITLE_MAX}
                  placeholder="যেমন: নতুন সুবিধা চালু হয়েছে!"
                  value={form.title}
                  onChange={(e) => set({ title: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="announcement-message">মেসেজ</FieldLabel>
                <Textarea
                  id="announcement-message"
                  rows={3}
                  maxLength={ANNOUNCEMENT_MESSAGE_MAX}
                  placeholder="দোকানদারদের যা জানাতে চান"
                  value={form.message}
                  onChange={(e) => set({ message: e.target.value })}
                />
                <FieldDescription>
                  {formatNumber(form.message.length)}/{formatNumber(ANNOUNCEMENT_MESSAGE_MAX)} অক্ষর
                </FieldDescription>
              </Field>
            </div>
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="announcement-link-label">বাটনের লেখা (ঐচ্ছিক)</FieldLabel>
                  <Input
                    id="announcement-link-label"
                    maxLength={30}
                    placeholder="যেমন: বিস্তারিত দেখুন"
                    value={form.linkLabel}
                    onChange={(e) => set({ linkLabel: e.target.value })}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="announcement-link">বাটনের লিংক</FieldLabel>
                  <Input
                    id="announcement-link"
                    placeholder="/dashboard/billing"
                    value={form.linkUrl}
                    onChange={(e) => set({ linkUrl: e.target.value })}
                  />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="announcement-ends">শেষ তারিখ (ঐচ্ছিক)</FieldLabel>
                <Input id="announcement-ends" type="date" value={form.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />
                <FieldDescription>এই দিনের পর আর দেখাবে না। খালি রাখলে বন্ধ না করা পর্যন্ত দেখাবে।</FieldDescription>
              </Field>
            </div>
          </div>

          <Field>
            <FieldLabel>প্রিভিউ</FieldLabel>
            {form.message.trim() ? (
              <AnnouncementView content={form} onClose={() => {}} className="overflow-hidden rounded-lg border" />
            ) : (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">মেসেজ লিখলে এখানে ব্যানারটি দেখা যাবে।</p>
            )}
          </Field>
        </CardContent>
        <CardFooter className="flex-wrap justify-end gap-3">
          {dirtySwitch && <span className="text-sm text-amber-700 dark:text-amber-400">Save করলে চালু/বন্ধ কার্যকর হবে</span>}
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />} Save
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
