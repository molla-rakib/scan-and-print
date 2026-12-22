"use server"

import { refresh } from "next/cache"
import { isValidObjectId } from "mongoose"
import { fail, type ActionResult } from "@/lib/action-result"
import { requireAdmin } from "@/lib/auth"
import { ServerError } from "@/lib/models"

/** Clears one error from the log, e.g. once it is fixed; it shows up again if it happens again. */
export async function deleteServerError(errorId: string): Promise<ActionResult> {
  await requireAdmin()
  if (!isValidObjectId(errorId)) return fail("এররটি পাওয়া যায়নি।")
  await ServerError.deleteOne({ _id: errorId })
  refresh()
  return { ok: true }
}
