// Request limits per client IP (lib/rate-limit.ts).
import assert from "node:assert/strict"
import { beforeEach, describe, test } from "node:test"
import { clientIp, hit, normalizeIp, resetLimits } from "../lib/rate-limit.ts"

describe("hit", () => {
  beforeEach(resetLimits)

  test("allows up to the limit in a window, then refuses until it resets", () => {
    const limit = { limit: 3, windowMs: 1000 }
    const t = 1_000_000
    assert.equal(hit("k", limit, 1, t).ok, true)
    assert.equal(hit("k", limit, 1, t + 10).ok, true)
    assert.equal(hit("k", limit, 1, t + 20).ok, true)
    const refused = hit("k", limit, 1, t + 30)
    assert.equal(refused.ok, false)
    assert.equal(refused.retryAfterMs, 970)
    assert.equal(hit("k", limit, 1, t + 1000).ok, true)
  })

  test("counts amounts (bytes) and adds nothing when refused", () => {
    const limit = { limit: 100, windowMs: 1000 }
    assert.equal(hit("bytes", limit, 60, 0).ok, true)
    assert.equal(hit("bytes", limit, 50, 1).ok, false)
    assert.equal(hit("bytes", limit, 40, 2).ok, true)
    assert.equal(hit("bytes", limit, 1, 3).ok, false)
  })

  test("keys are counted separately", () => {
    const limit = { limit: 1, windowMs: 1000 }
    assert.equal(hit("a", limit, 1, 0).ok, true)
    assert.equal(hit("b", limit, 1, 0).ok, true)
    assert.equal(hit("a", limit, 1, 0).ok, false)
  })
})

describe("client addresses", () => {
  test("uses the last X-Forwarded-For entry, the one the proxy added", () => {
    assert.equal(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 9.9.9.9" })), "9.9.9.9")
    assert.equal(clientIp(new Headers({ "x-forwarded-for": "9.9.9.9" })), "9.9.9.9")
    assert.equal(clientIp(new Headers({ "x-real-ip": "8.8.8.8" })), "8.8.8.8")
    assert.equal(clientIp(new Headers()), "unknown")
  })

  test("IPv4: ports and IPv6 wrapping removed", () => {
    assert.equal(normalizeIp("1.2.3.4"), "1.2.3.4")
    assert.equal(normalizeIp("1.2.3.4:5678"), "1.2.3.4")
    assert.equal(normalizeIp("::ffff:1.2.3.4"), "1.2.3.4")
  })

  test("IPv6 is counted per /64", () => {
    assert.equal(normalizeIp("2001:DB8:1:2:3:4:5:6"), "2001:db8:1:2::/64")
    assert.equal(normalizeIp("2001:db8:1:2:ffff::9"), "2001:db8:1:2::/64")
    assert.equal(normalizeIp("2001:db8::1"), "2001:db8:0:0::/64")
    assert.equal(normalizeIp("[2001:db8:abcd:12::5]:443"), "2001:db8:abcd:12::/64")
    assert.equal(normalizeIp("::1"), "0:0:0:0::/64")
  })
})
