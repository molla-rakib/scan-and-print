import assert from "node:assert/strict"
import { describe, it } from "node:test"
import zlib from "node:zlib"
import { PDFContext, PDFDocument, PDFRawStream, decodePDFRawStream } from "pdf-lib"
import { InvalidPdfError, MAX_PNG_PIXELS, UPLOAD_DECODE_BUDGET, checkPng, withDecodeBudget, withFileSlot } from "../lib/file-limits.ts"

/** A one-page PDF whose object streams each inflate to `sizes[i]` bytes of spaces. */
function pdfWithObjectStreams(sizes: number[]) {
  const parts = [
    "%PDF-1.5\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\n",
  ].map((text) => Buffer.from(text))
  sizes.forEach((size, i) => {
    const body = zlib.deflateSync(Buffer.concat([Buffer.from(`${10 + i} 0 << /A 1 >>`), Buffer.alloc(size, 0x20)]))
    parts.push(Buffer.from(`${4 + i} 0 obj\n<< /Type /ObjStm /N 1 /First ${String(10 + i).length + 3} /Length ${body.length} /Filter /FlateDecode >>\nstream\n`))
    parts.push(body, Buffer.from("\nendstream\nendobj\n"))
  })
  parts.push(Buffer.from("trailer\n<< /Root 1 0 R /Size 20 >>\n%%EOF\n"))
  return Buffer.concat(parts)
}

const load = (bytes: Uint8Array) => PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
const quiet = async <T>(fn: () => Promise<T>) => {
  // pdf-lib logs each object it skips.
  const log = console.log
  console.log = () => {}
  try {
    return await fn()
  } finally {
    console.log = log
  }
}

describe("PDF decode limits", () => {
  it("loads an ordinary PDF that uses object streams", async () => {
    const doc = await PDFDocument.create()
    for (let i = 0; i < 5; i++) doc.addPage().drawText(`Page ${i + 1}`)
    const bytes = await doc.save({ useObjectStreams: true })
    const loaded = await withDecodeBudget(UPLOAD_DECODE_BUDGET, () => load(bytes))
    assert.equal(loaded.getPageCount(), 5)
  })

  it("refuses one stream that inflates past the per-stream cap, without allocating it", async () => {
    const bomb = pdfWithObjectStreams([200 * 1024 * 1024])
    assert.ok(bomb.length < 400 * 1024, `bomb is ${bomb.length} bytes`)
    const before = process.resourceUsage().maxRSS
    await assert.rejects(quiet(() => withDecodeBudget(UPLOAD_DECODE_BUDGET, () => load(bomb))), InvalidPdfError)
    const grownMb = (process.resourceUsage().maxRSS - before) / 1024
    assert.ok(grownMb < 150, `peak memory grew ${grownMb.toFixed(0)} MB`)
  })

  it("refuses many streams that together pass the file's budget", async () => {
    const bytes = pdfWithObjectStreams([4_000_000, 4_000_000, 4_000_000])
    await assert.rejects(quiet(() => withDecodeBudget(10 * 1024 * 1024, () => load(bytes))), InvalidPdfError)
    // The same file within a budget that fits.
    const loaded = await quiet(() => withDecodeBudget(64 * 1024 * 1024, () => load(bytes)))
    assert.equal(loaded.getPageCount(), 1)
  })

  it("caps a single stream even outside a budget", () => {
    const raw = PDFRawStream.of(PDFContext.create().obj({ Filter: "FlateDecode" }), zlib.deflateSync(Buffer.alloc(100 * 1024 * 1024)))
    assert.throws(() => decodePDFRawStream(raw).decode(), InvalidPdfError)
  })
})

function chunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, "latin1"), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(zlib.crc32(body))
  return Buffer.concat([length, body, crc])
}
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
function png(width: number, height: number, extra: Buffer[] = [], end = true) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // 8-bit grayscale
  const pixels = zlib.deflateSync(Buffer.alloc(Math.min(height, 100) * (Math.min(width, 100) + 1)))
  return Buffer.concat([SIGNATURE, chunk("IHDR", header), ...extra, chunk("IDAT", pixels), ...(end ? [chunk("IEND", Buffer.alloc(0))] : [])])
}

describe("checkPng", () => {
  it("accepts an ordinary PNG, also at the pixel limit", () => {
    assert.doesNotThrow(() => checkPng(png(100, 100)))
    assert.doesNotThrow(() => checkPng(png(5000, 5000)))
    assert.doesNotThrow(() => checkPng(png(1080, 2400, [chunk("tEXt", Buffer.from("Software\0phone"))])))
  })
  it("refuses more pixels than the limit", () => {
    assert.ok(5001 * 5000 > MAX_PNG_PIXELS)
    assert.throws(() => checkPng(png(5001, 5000)), /অনেক বড়/)
    assert.throws(() => checkPng(png(30000, 30000)), /অনেক বড়/)
  })
  it("refuses animated PNGs", () => {
    assert.throws(() => checkPng(png(10, 10, [chunk("acTL", Buffer.from([0, 0, 0x27, 0x10, 0, 0, 0, 0]))])), /animated/)
  })
  it("refuses a chunk that runs past the end (pdf-lib would loop for ever)", () => {
    const broken = Buffer.concat([png(10, 10, [], false), Buffer.from([0x7f, 0xff, 0xff, 0xff]), Buffer.from("tEXt"), Buffer.alloc(20)])
    assert.throws(() => checkPng(broken), /পড়া যাচ্ছে না/)
  })
  it("refuses a PNG with no end, an empty size or no header", () => {
    assert.throws(() => checkPng(png(10, 10, [], false)), /পড়া যাচ্ছে না/)
    assert.throws(() => checkPng(png(0, 10)), /পড়া যাচ্ছে না/)
    assert.throws(() => checkPng(SIGNATURE), /পড়া যাচ্ছে না/)
  })
})

describe("withFileSlot", () => {
  it("runs at most two at a time and finishes every one", async () => {
    let running = 0
    let most = 0
    const results = await Promise.all(
      Array.from({ length: 7 }, (_, i) =>
        withFileSlot(async () => {
          running++
          most = Math.max(most, running)
          await new Promise((resolve) => setTimeout(resolve, 5))
          running--
          return i
        })
      )
    )
    assert.deepEqual(results, [0, 1, 2, 3, 4, 5, 6])
    assert.equal(most, 2)
  })
  it("frees the slot when the work throws", async () => {
    await assert.rejects(withFileSlot(() => Promise.reject(new Error("x"))))
    await assert.rejects(withFileSlot(() => Promise.reject(new Error("y"))))
    assert.equal(await withFileSlot(async () => "ok"), "ok")
  })
})
