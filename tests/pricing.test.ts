// What customers and shops pay: print prices per file, subscription fees, plan discounts, referral bonus.
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import {
  billingAmount,
  filePrice,
  monthlyFeeFor,
  printedSides,
  referralCreditFor,
  sheetCount,
  unitPrice,
  type PaperPrices,
} from "../lib/constants.ts"

const a4: PaperPrices = { size: "A4", bw: 3, color: 10, bwSheet: 5, colorSheet: 18 }

describe("print prices", () => {
  test("one side: pages × copies × page price", () => {
    assert.equal(filePrice(a4, { colorMode: "bw", duplex: false, copies: 2 }, 3), 18)
    assert.equal(filePrice(a4, { colorMode: "color", duplex: false, copies: 1 }, 4), 40)
  })

  test("both sides: sheets (two pages each, odd last page a full sheet) × sheet price", () => {
    assert.equal(sheetCount(30, true), 15)
    assert.equal(sheetCount(31, true), 16)
    assert.equal(sheetCount(31, false), 31)
    assert.equal(filePrice(a4, { colorMode: "bw", duplex: true, copies: 2 }, 3), 20)
    assert.equal(filePrice({ ...a4, colorSheet: 15 }, { colorMode: "color", duplex: true, copies: 1 }, 31), 240)
  })

  test("fractional sheet prices round to paisa", () => {
    assert.equal(filePrice({ ...a4, bwSheet: 2.5 }, { colorMode: "bw", duplex: true, copies: 1 }, 30), 37.5)
    assert.equal(filePrice({ ...a4, bw: 0.35 }, { colorMode: "bw", duplex: false, copies: 3 }, 7), 7.35)
  })

  test("unit price picks page or sheet price by sides and color", () => {
    assert.equal(unitPrice(a4, "bw", false), 3)
    assert.equal(unitPrice(a4, "color", false), 10)
    assert.equal(unitPrice(a4, "bw", true), 5)
    assert.equal(unitPrice(a4, "color", true), 18)
  })

  test("pages per sheet: printed sides are the pages divided onto each side", () => {
    assert.equal(printedSides(5, 2), 3)
    assert.equal(printedSides(4, 4), 1)
    assert.equal(printedSides(9, 4), 3)
    assert.equal(printedSides(3, 1), 3)
    assert.equal(printedSides(3, 0), 3)
  })
})

describe("subscription", () => {
  test("monthly fee is devices × device fee, at least one device", () => {
    assert.equal(monthlyFeeFor(300, 3, null), 900)
    assert.equal(monthlyFeeFor(300, 0, null), 300)
  })

  test("percent discount, never below zero", () => {
    assert.equal(monthlyFeeFor(300, 3, { kind: "percent", value: 50 }), 450)
    assert.equal(monthlyFeeFor(300, 3, { kind: "percent", value: 15 }), 765)
    assert.equal(monthlyFeeFor(300, 3, { kind: "percent", value: 150 }), 0)
  })

  test("fixed fee for the whole shop, never above the full price", () => {
    assert.equal(monthlyFeeFor(300, 3, { kind: "fixed", value: 500 }), 500)
    assert.equal(monthlyFeeFor(300, 3, { kind: "fixed", value: 1200 }), 900)
  })

  test("plan discounts: 3 months 5%, 6 months 10%, 12 months 15%", () => {
    assert.equal(billingAmount(300, 1), 300)
    assert.equal(billingAmount(300, 3), 855)
    assert.equal(billingAmount(300, 6), 1620)
    assert.equal(billingAmount(300, 12), 3060)
    // Not a plan: no discount.
    assert.equal(billingAmount(300, 2), 600)
  })

  test("referral bonus covers at most half a payment, in whole taka", () => {
    assert.equal(referralCreditFor(1000, 700), 500)
    assert.equal(referralCreditFor(1000, 120.7), 120)
    assert.equal(referralCreditFor(999, 1000), 499)
    assert.equal(referralCreditFor(1000, 0), 0)
    assert.equal(referralCreditFor(0, 100), 0)
  })
})
