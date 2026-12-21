"use client"

import { useState } from "react"
import { useAction } from "@/components/use-action"
import { referralCreditFor } from "@/lib/constants"
import { extendSubscription } from "../actions"
import { suggestedAmount, type AdminShop } from "../types"
import { useResetOnOpen } from "./use-reset-on-open"

/**
 * "মেয়াদ বাড়ান": days to add, the referral bonus used and the amount received (both suggested from the days),
 * reset to 30 days on open.
 */
export function useExtendDialog(shop: AdminShop, open: boolean, onClose: () => void) {
  const { pending, run } = useAction()
  const [days, setDaysState] = useState("30")
  const [amount, setAmount] = useState("")
  const [credit, setCreditState] = useState("0")

  function suggest(forDays: number) {
    const price = suggestedAmount(forDays, shop.monthlyFee)
    const bonus = referralCreditFor(price, shop.referralBonus)
    setCreditState(String(bonus))
    setAmount(String(price - bonus))
  }

  useResetOnOpen(open, () => {
    setDaysState("30")
    suggest(30)
  })

  function setDays(value: string) {
    setDaysState(value)
    suggest(Number(value) || 0)
  }

  function setCredit(value: string) {
    setCreditState(value)
    setAmount(String(Math.max(0, suggestedAmount(Number(days) || 0, shop.monthlyFee) - (Number(value) || 0))))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const received = Number(amount || 0)
    // A free extension uses no bonus.
    const creditUsed = received > 0 ? Number(credit || 0) : 0
    run(() => extendSubscription(shop.id, Number(days), received, creditUsed), { success: "পেমেন্ট রেকর্ড ও মেয়াদ বাড়ানো হয়েছে", onSuccess: onClose })
  }

  return { days, setDays, amount, setAmount, credit, setCredit, pending, submit }
}
