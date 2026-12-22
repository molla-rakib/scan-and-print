// Which printer may take which job, and the status a customer sees for an order.
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import {
  deviceCanPrint,
  orderStatus,
  printerDuplexes,
  printerHasPaper,
  versionAtLeast,
  type RoutablePrinter,
} from "../lib/constants.ts"

const printer = (caps: Partial<RoutablePrinter> = {}): RoutablePrinter => ({
  color: false,
  duplex: false,
  paperSizes: [],
  duplexSizes: [],
  agentVersion: "1.4.0",
  ...caps,
})

describe("printer capabilities", () => {
  test("A4 always fits; other sizes only when reported (or nothing was reported)", () => {
    assert.equal(printerHasPaper(printer({ paperSizes: ["A4"] }), "A4"), true)
    assert.equal(printerHasPaper(printer({ paperSizes: ["A4"] }), "A3"), false)
    assert.equal(printerHasPaper(printer({ paperSizes: ["A4", "Legal"] }), "Legal"), true)
    assert.equal(printerHasPaper(printer({ paperSizes: [] }), "A3"), true)
  })

  test("both sides: A4 trusts the duplex flag; other sizes need the driver's confirmation", () => {
    assert.equal(printerDuplexes(printer({ duplex: false }), "A4"), false)
    assert.equal(printerDuplexes(printer({ duplex: true }), "A4"), true)
    assert.equal(printerDuplexes(printer({ duplex: true }), "Legal"), false)
    assert.equal(printerDuplexes(printer({ duplex: true, duplexSizes: ["A4", "Legal"] }), "Legal"), true)
    assert.equal(printerDuplexes(printer({ duplex: true, duplexSizes: ["Legal"] }), "A4"), false)
  })

  test("agent versions compare numerically and ignore suffixes", () => {
    assert.equal(versionAtLeast("1.1.0", "1.1.0"), true)
    assert.equal(versionAtLeast("1.0.9", "1.1.0"), false)
    assert.equal(versionAtLeast("1.10.0", "1.9.0"), true)
    assert.equal(versionAtLeast("1.2.0-dev", "1.2.0"), true)
    assert.equal(versionAtLeast("2", "1.1.0"), true)
    assert.equal(versionAtLeast("", "1.1.0"), false)
    assert.equal(versionAtLeast(null, "1.1.0"), false)
  })
})

describe("deviceCanPrint", () => {
  test("color jobs need a color printer", () => {
    assert.equal(deviceCanPrint(printer(), { colorMode: "color" }), false)
    assert.equal(deviceCanPrint(printer({ color: true }), { colorMode: "color" }), true)
    assert.equal(deviceCanPrint(printer({ color: true }), { colorMode: "bw" }), true)
  })

  test("paper size and both sides must be supported", () => {
    assert.equal(deviceCanPrint(printer({ paperSizes: ["A4"] }), { colorMode: "bw", paperSize: "A3" }), false)
    assert.equal(deviceCanPrint(printer(), { colorMode: "bw", duplex: true }), false)
    assert.equal(deviceCanPrint(printer({ duplex: true }), { colorMode: "bw", duplex: true }), true)
    assert.equal(deviceCanPrint(printer({ duplex: true }), { colorMode: "bw", duplex: true, paperSize: "Legal" }), false)
  })

  test("agents before 1.1.0 only get plain A4 jobs (they would print every page on A4)", () => {
    const old = printer({ duplex: true, agentVersion: "1.0.1" })
    assert.equal(deviceCanPrint(old, { colorMode: "bw" }), true)
    assert.equal(deviceCanPrint(old, { colorMode: "bw", duplex: true }), false)
    assert.equal(deviceCanPrint(old, { colorMode: "bw", paperSize: "Legal" }), false)
    assert.equal(deviceCanPrint(old, { colorMode: "bw", pages: [1, 3] }), false)
    // Several pages per sheet are laid out by the server, so the agent prints the file as it is.
    assert.equal(deviceCanPrint(old, { colorMode: "bw", pages: [1, 3], perSheet: 2 }), true)
  })
})

describe("orderStatus", () => {
  test("payment states come from the order", () => {
    assert.equal(orderStatus({ status: "draft" }, []), "draft")
    assert.equal(orderStatus({ status: "pending_payment" }, [{ status: "pending_payment" }]), "pending_payment")
  })

  test("a placed order shows its least finished file", () => {
    assert.equal(orderStatus({ status: "placed" }, [{ status: "completed" }, { status: "printing" }]), "printing")
    assert.equal(orderStatus({ status: "placed" }, [{ status: "queued" }, { status: "failed" }]), "queued")
    assert.equal(orderStatus({ status: "placed" }, [{ status: "failed" }, { status: "completed" }]), "failed")
    assert.equal(orderStatus({ status: "placed" }, [{ status: "completed" }, { status: "cancelled" }]), "completed")
  })

  test("a placed order with every file cancelled (or none) is cancelled", () => {
    assert.equal(orderStatus({ status: "placed" }, [{ status: "cancelled" }]), "cancelled")
    assert.equal(orderStatus({ status: "placed" }, []), "cancelled")
  })
})
