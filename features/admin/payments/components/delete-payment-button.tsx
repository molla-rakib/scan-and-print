"use client"

import { Trash2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { formatTaka } from "@/lib/constants"
import { useDeletePayment } from "../hooks/use-delete-payment"

/**
 * Trash button of one payment in the history, with a confirmation that says what deleting changes:
 * `paid` drops it from this month's income, `bonusBack` is the referral bonus returned to the shop.
 */
export function DeletePaymentButton({ paymentId, label, paid, bonusBack }: { paymentId: string; label: string; paid: boolean; bonusBack: number }) {
  const { pending, confirming, setConfirming, confirmDelete } = useDeletePayment(paymentId)

  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label="পেমেন্টটি মুছুন" onClick={() => setConfirming(true)}>
        <Trash2Icon />
      </Button>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>পেমেন্টটি মুছবেন?</DialogTitle>
            <DialogDescription>{label}</DialogDescription>
          </DialogHeader>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
            <li>রেকর্ডটি স্থায়ীভাবে মুছে যাবে, আর ফেরত আনা যাবে না।</li>
            <li>দোকানের মেয়াদ বদলাবে না: এই পেমেন্টে যত দিন বেড়েছিল, তা থেকে যাবে।</li>
            {paid && <li>এই পেমেন্ট আয়ের হিসাব থেকে বাদ যাবে।</li>}
            {bonusBack > 0 && <li>এতে ব্যবহার করা {formatTaka(bonusBack)} রেফারেল বোনাস দোকানের ব্যালান্সে ফেরত যাবে।</li>}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={pending} onClick={confirmDelete}>
              {pending && <Spinner />} Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
