// Request limits per client IP, kept in this server process's memory. Production runs one Node process
// behind Caddy, so one counter per IP is exact there; after a restart the counters simply start again.
// No server-only imports, so the logic can be unit-tested (tests/rate-limit.test.ts).

export type Limit = { limit: number; windowMs: number }

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

/**
 * What one IP may do. Generous on purpose: a whole shop's customers can share one IP (shop Wi-Fi, mobile
 * operators' shared addresses), so these only stop floods and scripts, never a busy counter.
 */
export const LIMITS = {
  // Agent pairing codes (8 characters, valid 15 minutes): stops guessing them.
  pair: { limit: 20, windowMs: 10 * MINUTE },
  // Pieces of large uploads: 20 files × 15 pieces, with retries.
  uploadPiece: { limit: 600, windowMs: 10 * MINUTE },
  // Whole files (or the request joining a file's pieces) added to an order.
  uploadFile: { limit: 150, windowMs: 10 * MINUTE },
  // New draft orders: each takes a token number from the shop. A busy counter on shop Wi-Fi sees ~60 an hour.
  newOrder: { limit: 200, windowMs: HOUR },
  // Bytes uploaded to orders and counter transfers: keeps one IP from filling the disk.
  uploadBytes: { limit: 1024 * 1024 * 1024, windowMs: HOUR },
  // Files removed from a draft order.
  fileDelete: { limit: 200, windowMs: 10 * MINUTE },
  checkout: { limit: 60, windowMs: 10 * MINUTE },
  // Cash orders print without payment, so a script could waste a shop's paper (the owner can switch cash
  // off). One a minute still lets a busy shop's Wi-Fi through.
  cashOrder: { limit: 60, windowMs: HOUR },
  // Status pages poll every 2–3 s while open; this allows about 30 open pages per IP.
  poll: { limit: 6000, windowMs: 10 * MINUTE },
  // Files a customer's phone sends to the shop PC.
  transferFile: { limit: 120, windowMs: 10 * MINUTE },
  // Google sign-in callbacks.
  login: { limit: 30, windowMs: 10 * MINUTE },
} satisfies Record<string, Limit>

export type LimitName = keyof typeof LIMITS

type Window = { count: number; resetAt: number }
type Store = { windows: Map<string, Window>; lastSweep: number }

// On globalThis so every route bundle (and hot reloads in development) share one set of counters.
const globalStore = globalThis as unknown as { __mudronRateLimit?: Store }
const store = (globalStore.__mudronRateLimit ??= { windows: new Map(), lastSweep: 0 })

/** Counters at most this many; past it the oldest windows are dropped (an attacker rotating IPs can't eat memory). */
const MAX_KEYS = 200_000

function sweep(now: number) {
  if (now - store.lastSweep < MINUTE && store.windows.size < MAX_KEYS) return
  store.lastSweep = now
  for (const [key, window] of store.windows) if (window.resetAt <= now) store.windows.delete(key)
  // Maps keep insertion order, so the first keys are the oldest windows.
  for (const key of store.windows.keys()) {
    if (store.windows.size < MAX_KEYS) break
    store.windows.delete(key)
  }
}

/**
 * Adds `amount` to `key`'s counter in the current window. Refused (and nothing added) when that would pass
 * the limit; `retryAfterMs` says when the window resets.
 */
export function hit(key: string, { limit, windowMs }: Limit, amount = 1, now = Date.now()) {
  sweep(now)
  let window = store.windows.get(key)
  if (!window || window.resetAt <= now) {
    window = { count: 0, resetAt: now + windowMs }
    store.windows.set(key, window)
  }
  if (window.count + amount > limit) return { ok: false as const, retryAfterMs: window.resetAt - now }
  window.count += amount
  return { ok: true as const, retryAfterMs: 0 }
}

/** Forgets every counter (tests). */
export function resetLimits() {
  store.windows.clear()
  store.lastSweep = 0
}

/**
 * The client's address as one counter key. Caddy puts the address it saw last in X-Forwarded-For (and Next
 * adds the socket address when there is no proxy), so the last entry is the one nobody can fake. IPv6
 * clients are counted per /64, the block one customer line usually gets.
 */
export function clientIp(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for") ?? ""
  const last = forwarded.split(",").map((part) => part.trim()).filter(Boolean).pop() ?? headers.get("x-real-ip") ?? ""
  return normalizeIp(last) || "unknown"
}

export function normalizeIp(raw: string) {
  let ip = raw.trim().toLowerCase()
  // "[2001:db8::1]:443" or "1.2.3.4:5678" → the address alone.
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(ip)
  if (bracketed) ip = bracketed[1]
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(":"))
  // IPv4 written as IPv6 ("::ffff:1.2.3.4").
  const mapped = /^::ffff:(\d{1,3}(\.\d{1,3}){3})$/.exec(ip)
  if (mapped) return mapped[1]
  if (!ip.includes(":")) return ip
  return ipv6Prefix64(ip)
}

/** The first four groups of an IPv6 address ("2001:db8:1:2::5" → "2001:db8:1:2::/64"). */
function ipv6Prefix64(ip: string) {
  const [head, tail = ""] = ip.split("::")
  const left = head ? head.split(":") : []
  const right = ip.includes("::") ? (tail ? tail.split(":") : []) : []
  const groups = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`
}
