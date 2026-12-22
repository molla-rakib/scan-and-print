"use client"

import { useState } from "react"
import { useAction } from "@/components/use-action"
import { deletePayment } from "../actions"

/** Deleting one payment record after the admin confirms it in a dialog. */
export function useDeletePayment(paymentId: string) {
  const { pending, run } = useAction()
  const [confirming, setConfirming] = useState(false)

  function confirmDelete() {
    run(() => deletePayment(paymentId), { success: "পেমেন্ট মুছে ফেলা হয়েছে", onSuccess: () => setConfirming(false) })
  }

  return { pending, confirming, setConfirming, confirmDelete }
}
