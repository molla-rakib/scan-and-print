"use client"

import { Trash2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useDeleteError } from "../hooks/use-delete-error"

/** Removes one error from the log. */
export function DeleteErrorButton({ errorId }: { errorId: string }) {
  const { pending, remove } = useDeleteError(errorId)

  return (
    <Button variant="ghost" size="icon-sm" aria-label="এররটি মুছুন" disabled={pending} onClick={remove}>
      {pending ? <Spinner /> : <Trash2Icon />}
    </Button>
  )
}
