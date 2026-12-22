import "server-only"
import { NextResponse } from "next/server"
import type { z } from "zod"
import { connectDb } from "@/lib/db"
import { sha256 } from "@/lib/crypto"
import { Agent } from "@/lib/models"
import { LIMITS, clientIp, hit, type LimitName } from "@/lib/rate-limit"

export function jsonError(message: string, status = 400, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers })
}

export async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T> | null> {
  const body = await request.json().catch(() => null)
  const result = schema.safeParse(body)
  return result.success ? result.data : null
}

/**
 * Counts `amount` against the client's `name` limit (lib/rate-limit.ts). Returns a 429 response to send
 * back when the limit is used up, or null to carry on.
 */
export function rateLimit(request: Request, name: LimitName, amount = 1) {
  const result = hit(`${name}:${clientIp(request.headers)}`, LIMITS[name], amount)
  if (result.ok) return null
  if (name === "uploadBytes" || name === "cashOrder") console.warn("Rate limit reached", name, clientIp(request.headers))
  return jsonError("অনেক বেশি অনুরোধ এসেছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", 429, {
    "Retry-After": String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))),
  })
}

/**
 * The declared body size, or null when it is missing or larger than `max`. Upload routes read the whole
 * body into memory, so they refuse a body of unknown size (browsers and the agent always send the length).
 */
export function declaredLength(request: Request, max: number) {
  const length = Number(request.headers.get("content-length"))
  return Number.isFinite(length) && length > 0 && length <= max ? length : null
}

/** Authenticates a shop agent by its bearer token and records that it is online. */
export async function authenticateAgent(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  if (!token || token.length > 200) return null
  await connectDb()
  return Agent.findOneAndUpdate({ tokenHash: sha256(token) }, { $set: { lastSeenAt: new Date() } }, { returnDocument: "after" })
}
