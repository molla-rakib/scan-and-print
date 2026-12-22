"use server"

import type { ActionResult } from "@/lib/action-result"
import { getCurrentUser } from "@/lib/auth"
import { User } from "@/lib/models"
import { deleteSession } from "@/lib/session"

/**
 * Ends the session. The browser then opens /login itself: a redirect() here would reach the client as a
 * thrown error (see CLAUDE.md, "Server actions").
 */
export async function logout(): Promise<ActionResult> {
  await deleteSession()
  return { ok: true }
}

/** Ends every session of this user, on every device (e.g. after losing a phone), then this one. */
export async function logoutEverywhere(): Promise<ActionResult> {
  const user = await getCurrentUser()
  if (user) await User.updateOne({ _id: user.id }, { $inc: { sessionVersion: 1 } })
  await deleteSession()
  return { ok: true }
}
