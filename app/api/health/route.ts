import mongoose from "mongoose"
import { connection } from "next/server"
import { connectDb } from "@/lib/db"

/**
 * Health check for Docker and uptime monitors: 200 when the app runs and the database answers, 503 when
 * it doesn't. Says nothing else about the server.
 */
export async function GET() {
  await connection()
  try {
    await connectDb()
    await mongoose.connection.db!.admin().command({ ping: 1 }, { signal: AbortSignal.timeout(3000) })
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("Health check failed", error)
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } })
  }
}
