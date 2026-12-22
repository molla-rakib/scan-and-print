import "server-only"
import { containsRegex, type ListParams } from "@/lib/list-params"
import { ServerError } from "@/lib/models"

/** The error log, most recent first; the search box matches the message, the route or the path. */
export async function loadServerErrors({ q, skip, limit }: ListParams) {
  const regex = containsRegex(q)
  const filter = regex ? { $or: [{ message: regex }, { route: regex }, { path: regex }] } : {}
  const [rows, total] = await Promise.all([
    ServerError.find(filter).sort({ lastAt: -1, _id: -1 }).skip(skip).limit(limit),
    ServerError.countDocuments(filter),
  ])
  return { rows, total }
}

/** One error as loaded for the table. */
export type ServerErrorRow = Awaited<ReturnType<typeof loadServerErrors>>["rows"][number]
