// The server error log's grouping and filtering (lib/error-log.ts).
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { errorFingerprint, errorShape, isReportable, pathOnly, writeBudget } from "../lib/error-log.ts"

const withDigest = (digest: string) => Object.assign(new Error("boom"), { digest })

describe("isReportable", () => {
  test("ordinary errors, thrown strings and null are kept", () => {
    assert.equal(isReportable(new Error("boom")), true)
    assert.equal(isReportable(new TypeError("x is undefined")), true)
    assert.equal(isReportable("plain string"), true)
    assert.equal(isReportable(null), true)
  })

  test("Next.js redirects, 404s and prerender bailouts are not errors", () => {
    for (const digest of [
      "NEXT_REDIRECT;replace;/login;307;",
      "NEXT_HTTP_ERROR_FALLBACK;404",
      "NEXT_PRERENDER_INTERRUPTED",
      "DYNAMIC_SERVER_USAGE",
      "BAILOUT_TO_CLIENT_SIDE_RENDERING",
    ]) {
      assert.equal(isReportable(withDigest(digest)), false, digest)
    }
  })

  test("a React render digest (a number) is still an error", () => {
    assert.equal(isReportable(withDigest("2338771498")), true)
  })

  test("a visitor closing the page is not an error", () => {
    const aborted = new Error("aborted")
    aborted.name = "ResponseAborted"
    assert.equal(isReportable(aborted), false)
  })
})

describe("errorFingerprint", () => {
  test("repeats that differ only in values, ids and numbers share one entry", () => {
    const cast = (value: string) => `Cast to ObjectId failed for value "${value}" (type string) at path "_id"`
    assert.equal(errorFingerprint("route", "/api/x", cast("abc")), errorFingerprint("route", "/api/x", cast("zzz")))
    assert.equal(
      errorFingerprint("render", "/s/[slug]", "No shop 6650f1c2a9b8e7d6c5b4a391"),
      errorFingerprint("render", "/s/[slug]", "No shop 6650f1c2a9b8e7d6c5b4a392")
    )
    assert.equal(errorFingerprint("route", "/a", "took 1532 ms"), errorFingerprint("route", "/a", "took 87 ms"))
  })

  test("other messages, routes or kinds stay apart", () => {
    const base = errorFingerprint("route", "/api/x", "boom")
    assert.notEqual(base, errorFingerprint("route", "/api/x", "bang"))
    assert.notEqual(base, errorFingerprint("route", "/api/y", "boom"))
    assert.notEqual(base, errorFingerprint("action", "/api/x", "boom"))
  })

  test("the shape keeps the readable part", () => {
    assert.equal(errorShape(`Order 'ab12' has 3 files`), "Order … has # files")
  })
})

describe("pathOnly", () => {
  test("drops the query string and fragment", () => {
    assert.equal(pathOnly("/api/bkash/callback?order=abc&paymentID=123"), "/api/bkash/callback")
    assert.equal(pathOnly("/j/abc#top"), "/j/abc")
    assert.equal(pathOnly("/plain"), "/plain")
  })

  test("is at most 300 characters", () => {
    assert.equal(pathOnly(`/${"a".repeat(500)}`).length, 300)
  })
})

describe("writeBudget", () => {
  test("allows the limit per window, then refuses until the window turns", () => {
    let now = 1_000
    const take = writeBudget(3, 60_000, () => now)
    assert.deepEqual([take(), take(), take(), take()], [true, true, true, false])
    now += 59_999
    assert.equal(take(), false)
    now += 1
    assert.equal(take(), true)
  })

  test("works from the first call at time zero", () => {
    const take = writeBudget(1, 1000, () => 0)
    assert.equal(take(), true)
    assert.equal(take(), false)
  })
})
