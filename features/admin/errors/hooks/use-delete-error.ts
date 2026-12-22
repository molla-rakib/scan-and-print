"use client"

import { useAction } from "@/components/use-action"
import { deleteServerError } from "../actions"

/** The trash button of one error in the log: no confirmation, an error that happens again comes back. */
export function useDeleteError(errorId: string) {
  const { pending, run } = useAction()

  function remove() {
    run(() => deleteServerError(errorId), { success: "এররটি মুছে ফেলা হয়েছে" })
  }

  return { pending, remove }
}
