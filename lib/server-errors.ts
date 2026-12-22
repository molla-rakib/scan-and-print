import "server-only"
import { connectDb } from "@/lib/db"
import { ERROR_WRITES_PER_MINUTE, errorFingerprint, isReportable, pathOnly, writeBudget } from "@/lib/error-log"
import { ServerError } from "@/lib/models"

type RequestInfo = { path: string; method: string }
type ErrorContext = { routePath?: string; routeType?: string }

const takeWrite = writeBudget(ERROR_WRITES_PER_MINUTE, 60_000)

/** How long a request that already failed waits for its error to be saved. */
const WRITE_WAIT_MS = 3000

/**
 * Keeps an unexpected server error for Admin → এরর; instrumentation.ts calls it for every error Next.js
 * catches. Repeats of one error in one place add to its count. Never throws, and stops waiting after 3 s so a
 * slow or missing database can't hold up the response; the error is in the container log either way.
 */
export async function recordServerError(error: unknown, request: RequestInfo, context: ErrorContext) {
  if (!isReportable(error) || !takeWrite()) return
  const kind = context.routeType ?? ""
  const route = context.routePath ?? ""
  const message = ((error instanceof Error ? error.message || error.name : String(error)) || "Error").slice(0, 1000)
  const stack = error instanceof Error ? (error.stack ?? "").slice(0, 4000) : ""
  const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest).slice(0, 100) : ""

  const write = (async () => {
    await connectDb()
    const now = new Date()
    await ServerError.updateOne(
      { fingerprint: errorFingerprint(kind, route, message) },
      {
        $set: { kind, route, path: pathOnly(request.path), method: request.method.slice(0, 10), message, stack, digest, lastAt: now },
        $setOnInsert: { firstAt: now },
        $inc: { count: 1 },
      },
      { upsert: true }
    )
  })().catch(() => {})

  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, WRITE_WAIT_MS)
  })
  await Promise.race([write, timeout])
  clearTimeout(timer)
}
