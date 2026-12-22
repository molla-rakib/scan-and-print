"use client"

import { MessageCircleIcon, PlusIcon, StarIcon, Trash2Icon } from "lucide-react"
import { IconTile } from "@/components/icon-tile"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { formatNumber } from "@/lib/constants"
import { useSupportForm, type SupportInitial } from "../hooks/use-support-form"

/** Our support WhatsApp numbers: the main one (footer, help boxes, bill page) and others listed on /support. */
export function SupportForm({ initial }: { initial: SupportInitial }) {
  const { rows, message, setMessage, update, remove, makeMain, add, canAdd, pending, submit } = useSupportForm(initial)

  return (
    <Card>
      <form className="contents" onSubmit={submit}>
        <CardHeader>
          <div className="flex items-center gap-3">
            <IconTile icon={MessageCircleIcon} tone="emerald" />
            <div>
              <CardTitle>সাপোর্ট WhatsApp</CardTitle>
              <CardDescription>
                মূল নম্বরটি সাইটের ফুটার, গাইড, সাহায্যের বক্স আর বিল পেজে দেখায়। সাপোর্ট পেজে সব নম্বর দেখায়।
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {rows.map((row, i) => (
            <div key={row.id} className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                {i === 0 ? (
                  <Badge>মূল নম্বর</Badge>
                ) : (
                  <span className="text-sm text-muted-foreground">নম্বর {formatNumber(i + 1)}</span>
                )}
                <div className="flex items-center gap-1">
                  {i > 0 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => makeMain(row.id)}>
                      <StarIcon /> মূল করুন
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="নম্বরটি মুছুন"
                    disabled={rows.length === 1}
                    onClick={() => remove(row.id)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor={`support-number-${row.id}`}>WhatsApp নম্বর</FieldLabel>
                  <Input
                    id={`support-number-${row.id}`}
                    inputMode="tel"
                    placeholder="01XXXXXXXXX"
                    required
                    value={row.number}
                    onChange={(e) => update(row.id, { number: e.target.value })}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`support-label-${row.id}`}>লেবেল (ঐচ্ছিক)</FieldLabel>
                  <Input
                    id={`support-label-${row.id}`}
                    placeholder="যেমন: বিল ও পেমেন্ট"
                    maxLength={40}
                    value={row.label}
                    onChange={(e) => update(row.id, { label: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          ))}
          {canAdd && (
            <Button type="button" variant="outline" className="self-start" onClick={add}>
              <PlusIcon /> নম্বর যোগ করুন
            </Button>
          )}
          <Field>
            <FieldLabel htmlFor="support-message">চ্যাটের শুরুর মেসেজ</FieldLabel>
            <Input id="support-message" maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} />
            <FieldDescription>
              কেউ নম্বরে ক্লিক করলে WhatsApp-এ এই লেখাটি আগে থেকে লেখা থাকবে, তাই সাপোর্টের মেসেজ সহজে চেনা যাবে। খালি রাখলে কিছু লেখা থাকবে না।
            </FieldDescription>
          </Field>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />} Save
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
