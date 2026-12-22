// What customers type: page ranges (also in Bangla digits) and mobile numbers.
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { cleanPages, formatPageSelection, normalizeBdPhone, pagesToRanges, parsePageRanges } from "../lib/constants.ts"

describe("page ranges", () => {
  test("reads ranges and single pages, in English or Bangla digits", () => {
    assert.deepEqual(parsePageRanges("1-3, 5", 10), [1, 2, 3, 5])
    assert.deepEqual(parsePageRanges("১-৩, ৫", 10), [1, 2, 3, 5])
    assert.deepEqual(parsePageRanges("1–3", 10), [1, 2, 3])
    assert.deepEqual(parsePageRanges("2,2,3", 10), [2, 3])
  })

  test("drops pages past the end of the document", () => {
    assert.deepEqual(parsePageRanges("8-20", 10), [8, 9, 10])
  })

  test("refuses what it can't read", () => {
    assert.equal(parsePageRanges("3-1", 10), null)
    assert.equal(parsePageRanges("abc", 10), null)
    assert.equal(parsePageRanges("0", 10), null)
    assert.equal(parsePageRanges("1-", 10), null)
  })

  test("SumatraPDF range strings", () => {
    assert.equal(pagesToRanges([1, 2, 3, 5, 7, 8]), "1-3,5,7-8")
    assert.equal(pagesToRanges([4]), "4")
    assert.equal(pagesToRanges([]), "")
  })

  test("cleaned page lists: sorted, unique, whole pages inside the document", () => {
    assert.deepEqual(cleanPages([5, 1, 1, 99, 0, 2.5, 3], 5), [1, 3, 5])
  })

  test("Bangla summary of a selection", () => {
    assert.equal(formatPageSelection([], 5), "সব পৃষ্ঠা")
    assert.equal(formatPageSelection([1, 2, 3, 4, 5], 5), "সব পৃষ্ঠা")
    assert.equal(formatPageSelection([1, 2, 3, 5], 10), "১-৩, ৫")
  })
})

describe("Bangladeshi mobile numbers", () => {
  test("accepts the usual ways of writing one", () => {
    assert.equal(normalizeBdPhone("01712345678"), "01712345678")
    assert.equal(normalizeBdPhone("+880 1712-345678"), "01712345678")
    assert.equal(normalizeBdPhone("8801712345678"), "01712345678")
    assert.equal(normalizeBdPhone("০১৭১২৩৪৫৬৭৮"), "01712345678")
    assert.equal(normalizeBdPhone("(017) 1234-5678"), "01712345678")
  })

  test("refuses numbers that can't be a mobile number", () => {
    assert.equal(normalizeBdPhone("01212345678"), null)
    assert.equal(normalizeBdPhone("0171234567"), null)
    assert.equal(normalizeBdPhone("017123456789"), null)
    assert.equal(normalizeBdPhone("hello"), null)
  })
})
