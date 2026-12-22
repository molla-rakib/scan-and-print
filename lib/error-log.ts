// The pure parts of the server error log (lib/server-errors.ts, shown in Admin → এরর): which errors count,
// how repeats of one error are grouped, and how many writes one server process may make. No database, so
// tests/error-log.test.ts covers them.
import { createHash } from "node:crypto"

/** An error is forgotten this many days after it last happened. */
export const ERROR_LOG_DAYS = 14

/** One server process writes at most this many errors a minute; repeats beyond that in a flood aren't counted. */
export const ERROR_WRITES_PER_MINUTE = 60

// Next.js throws these to redirect, show a 404 or stop a prerender: control flow, not errors.
const CONTROL_FLOW_DIGESTS = ["NEXT_", "DYNAMIC_SERVER_USAGE", "BAILOUT_TO_CLIENT_SIDE_RENDERING"]

/** False for Next.js's control-flow throws and for a visitor who closed the page mid-response. */
export function isReportable(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return true
  const { digest, name } = error as { digest?: unknown; name?: unknown }
  if (name === "ResponseAborted") return false
  return !(typeof digest === "string" && CONTROL_FLOW_DIGESTS.some((prefix) => digest.startsWith(prefix)))
}

/** The message with what changes between occurrences (quoted values, ids, numbers) blanked out. */
export function errorShape(message: string): string {
  return message
    .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "…")
    .replace(/\b[0-9a-f]{12,}\b/gi, "…")
    .replace(/\d+/g, "#")
    .slice(0, 300)
}

/** Occurrences of the same error in the same place share one log entry. */
export function errorFingerprint(kind: string, route: string, message: string): string {
  return createHash("sha256").update(`${kind}\n${route}\n${errorShape(message)}`).digest("hex").slice(0, 32)
}

/** The request path without its query string (it can hold ids and tokens), at most 300 characters. */
export function pathOnly(path: string): string {
  return path.split(/[?#]/, 1)[0].slice(0, 300)
}

/** A budget of `limit` uses per `windowMs`: the returned function takes one use and says whether it fit. */
export function writeBudget(limit: number, windowMs: number, now: () => number = Date.now) {
  let windowStart = -Infinity
  let used = 0
  return () => {
    const time = now()
    if (time - windowStart >= windowMs) {
      windowStart = time
      used = 0
    }
    if (used >= limit) return false
    used++
    return true
  }
}
