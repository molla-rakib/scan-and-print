"use client"

import { useState } from "react"
import { useAction } from "@/components/use-action"
import type { AnnouncementTone } from "@/lib/constants"
import { updateAnnouncement } from "../actions"

export type AnnouncementInitial = {
  enabled: boolean
  tone: AnnouncementTone
  title: string
  message: string
  linkUrl: string
  linkLabel: string
  /** "YYYY-MM-DD" (Dhaka) or "". */
  endsOn: string
}

/** The announcement form; `live` is whether the saved one is switched on, `dirtySwitch` while the switch differs from it. */
export function useAnnouncementForm(initial: AnnouncementInitial) {
  const { pending, run } = useAction()
  const [form, setForm] = useState(initial)
  const [savedEnabled, setSavedEnabled] = useState(initial.enabled)
  const set = (patch: Partial<AnnouncementInitial>) => setForm((f) => ({ ...f, ...patch }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    run(() => updateAnnouncement(form), {
      success: form.enabled ? "Save হয়েছে, সব দোকানদার ঘোষণাটি দেখবেন" : "Save হয়েছে। ঘোষণা বন্ধ আছে, তাই কেউ দেখবেন না।",
      onSuccess: () => setSavedEnabled(form.enabled),
    })
  }

  return { form, set, pending, submit, live: savedEnabled, dirtySwitch: form.enabled !== savedEnabled }
}
