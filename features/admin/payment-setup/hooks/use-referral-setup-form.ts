"use client"

import { useState } from "react"
import { useAction } from "@/components/use-action"
import { updateReferral } from "../actions"
import { SAVED } from "../constants"

export type ReferralInitial = { enabled: boolean; reward: string; welcome: string }

/** Referral bonus settings; `dirtySwitch` while the on/off switch differs from what is saved. */
export function useReferralSetupForm(initial: ReferralInitial) {
  const { pending, run } = useAction()
  const [form, setForm] = useState(initial)
  const [savedEnabled, setSavedEnabled] = useState(initial.enabled)
  const set = (patch: Partial<ReferralInitial>) => setForm((f) => ({ ...f, ...patch }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    run(() => updateReferral({ enabled: form.enabled, reward: Number(form.reward), welcome: Number(form.welcome) }), {
      success: SAVED,
      onSuccess: () => setSavedEnabled(form.enabled),
    })
  }

  return { form, set, pending, submit, dirtySwitch: form.enabled !== savedEnabled }
}
