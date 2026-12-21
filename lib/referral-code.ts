// Shared between server, client and proxy.ts: no server-only imports here.

/** Remembers the code of the invite link (/r/CODE) a visitor opened, until they set up their shop. */
export const REFERRAL_COOKIE = "mudron_ref"
export const REFERRAL_COOKIE_DAYS = 30

export const REFERRAL_CODE_LENGTH = 6
/** The letters and digits `randomCode()` uses (no 0/O/1/I). */
const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/

/** " k7p-2qx " → "K7P2QX", or null if it can't be a referral code. */
export function normalizeReferralCode(input: string): string | null {
  const code = input.replace(/[\s-]/g, "").toUpperCase()
  return CODE_PATTERN.test(code) ? code : null
}
