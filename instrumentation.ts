import type { Instrumentation } from "next"

/**
 * Every unexpected server error is also kept in MongoDB for Admin → এরর (lib/server-errors.ts): the
 * container's own log is capped and starts over on every deploy. Next.js's redirects and 404s are not
 * errors and never get here.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { recordServerError } = await import("@/lib/server-errors")
  await recordServerError(error, request, context)
}
