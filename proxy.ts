import { NextResponse, type NextRequest } from "next/server"
import { REFERRAL_COOKIE, REFERRAL_COOKIE_DAYS, normalizeReferralCode } from "@/lib/referral-code"
import { SESSION_COOKIE } from "@/lib/session-cookie"

// Fast, optimistic check only: pages and actions still verify the session themselves.
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/r/")) return rememberReferral(request)
  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url))
  }
  return NextResponse.next()
}

/** Invite link (/r/CODE): keeps the code so onboarding can fill it in, even if the owner signs up days later. */
function rememberReferral(request: NextRequest) {
  const response = NextResponse.next()
  const code = normalizeReferralCode(request.nextUrl.pathname.slice("/r/".length))
  // Readable by the onboarding form, so not httpOnly; the code is public anyway.
  if (code) response.cookies.set(REFERRAL_COOKIE, code, { path: "/", sameSite: "lax", maxAge: REFERRAL_COOKIE_DAYS * 24 * 60 * 60 })
  return response
}

export const config = {
  matcher: ["/dashboard/:path*", "/onboarding", "/r/:code"],
}
