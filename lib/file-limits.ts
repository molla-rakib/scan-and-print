// Limits on the work one uploaded file can make the server do. pdf-lib inflates a PDF's compressed object
// streams in full while loading it, and turns a PNG into raw pixels, so a file of a few hundred KB built to
// expand ("zip bomb") could claim gigabytes and take the whole site down. Measured: a 300 KB PDF took 300 MB,
// a 61 KB PNG 550 MB. No server-only imports, so it can be unit-tested (tests/file-limits.test.ts).

import { AsyncLocalStorage } from "node:async_hooks"
import { PDFContext, PDFRawStream, decodePDFRawStream } from "pdf-lib"

/** A file we can't or won't print; the message (Bangla) is shown to the customer. */
export class InvalidPdfError extends Error {}

/** The most one compressed stream in a PDF may inflate to. Real object streams are a few MB at most. */
export const MAX_STREAM_BYTES = 64 * 1024 * 1024
/** The most all of a PDF's streams together may inflate to while it is checked on upload. */
export const UPLOAD_DECODE_BUDGET = 128 * 1024 * 1024
/** …and while its pages are laid out several to a sheet, which reads every page's content. */
export const LAYOUT_DECODE_BUDGET = 1024 * 1024 * 1024
/** The most pixels a PNG may have (e.g. 5000 × 5000): embedding one takes about 9 bytes a pixel. */
export const MAX_PNG_PIXELS = 25_000_000

const TOO_COMPLEX = "এই PDF খুলতে অনেক বেশি মেমরি লাগে, তাই নেওয়া যাচ্ছে না। অন্যভাবে PDF বানিয়ে আবার দিন।"

type Budget = { left: number; exceeded: boolean }
// On globalThis so that a hot-reloaded copy of this module still sees the budget the patch below reads.
const shared = globalThis as unknown as { __mudronDecodeBudgets?: AsyncLocalStorage<Budget> }
const budgets = (shared.__mudronDecodeBudgets ??= new AsyncLocalStorage<Budget>())

type Decoder = { buffer: Uint8Array; minBufferLength: number; ensureBuffer(requested: number): Uint8Array }
type Guarded = Decoder["ensureBuffer"] & { mudronGuard?: true }

// Every pdf-lib decoder (Flate, LZW, ASCII85, …) grows its output through DecodeStream.ensureBuffer, and
// pdf-lib doesn't export that class: reach it through a decoder that its public decodePDFRawStream returns.
const sample = decodePDFRawStream(PDFRawStream.of(PDFContext.create().obj({ Filter: "ASCIIHexDecode" }), new Uint8Array()))
const decoder = Object.getPrototypeOf(Object.getPrototypeOf(sample)) as Decoder
if (typeof decoder.ensureBuffer !== "function") throw new Error("pdf-lib changed: DecodeStream.ensureBuffer not found")

if (!(decoder.ensureBuffer as Guarded).mudronGuard) {
  const grow = decoder.ensureBuffer
  const guarded: Guarded = function (this: Decoder, requested: number) {
    if (requested > this.buffer.byteLength) {
      // The size pdf-lib is about to allocate: the first power of two from minBufferLength that fits.
      let size = this.minBufferLength
      while (size < requested) size *= 2
      const budget = budgets.getStore()
      const added = size - this.buffer.byteLength
      if (size > MAX_STREAM_BYTES || (budget && added > budget.left)) {
        // pdf-lib skips an object it can't read and loads on, so mark the file too: see withDecodeBudget.
        if (budget) budget.exceeded = true
        throw new InvalidPdfError(TOO_COMPLEX)
      }
      if (budget) budget.left -= added
    }
    return grow.call(this, requested)
  }
  guarded.mudronGuard = true
  decoder.ensureBuffer = guarded
}

/**
 * Runs fn with at most `bytes` of PDF stream data inflated in all. A file that needs more is refused with
 * InvalidPdfError, even where pdf-lib swallowed the error and went on without the object.
 */
export async function withDecodeBudget<T>(bytes: number, fn: () => Promise<T>): Promise<T> {
  const budget: Budget = { left: bytes, exceeded: false }
  try {
    const result = await budgets.run(budget, fn)
    if (budget.exceeded) throw new InvalidPdfError(TOO_COMPLEX)
    return result
  } catch (error) {
    if (budget.exceeded) throw new InvalidPdfError(TOO_COMPLEX)
    throw error
  }
}

/**
 * Refuses a PNG that pdf-lib's decoder can't safely read. It trusts the file: a chunk claiming to run past
 * the end makes it loop for ever (and the whole server with it), it holds every pixel in memory, and it
 * decodes every frame of an animated PNG, however many, before refusing it.
 */
export function checkPng(bytes: Uint8Array) {
  const unreadable = () => new InvalidPdfError("ছবিটি পড়া যাচ্ছে না। অন্য একটি ছবি দিন।")
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
  // The 8-byte signature, then the IHDR chunk: length, "IHDR", width, height, …
  if (bytes.length < 33 || type(12) !== "IHDR") throw unreadable()
  const pixels = view.getUint32(16) * view.getUint32(20)
  if (!pixels) throw unreadable()
  if (pixels > MAX_PNG_PIXELS) throw new InvalidPdfError("ছবিটি অনেক বড় (৫০০০ × ৫০০০ পিক্সেলের বেশি)। ছোট করে বা JPG করে আবার দিন।")
  // Walk the chunks as the decoder does (length, type, data, CRC): each must fit in the file, the walk must
  // reach IEND, and none may be animation control.
  for (let at = 8; ; ) {
    if (at + 12 > bytes.length) throw unreadable()
    const length = view.getUint32(at)
    const name = type(at + 4)
    if (at + 12 + length > bytes.length) throw unreadable()
    if (name === "acTL") throw new InvalidPdfError("চলমান (animated) PNG ছবি নেওয়া যায় না। সাধারণ ছবি দিন।")
    if (name === "IEND") return
    at += 12 + length
  }
}

/** How many files may be read or built at once: a burst of uploads then waits instead of exhausting memory. */
const FILE_SLOTS = 2
let running = 0
const waiting: (() => void)[] = []

/** Runs heavy file work (reading or building a PDF) when one of the FILE_SLOTS is free. */
export async function withFileSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running < FILE_SLOTS) running++
  else await new Promise<void>((resolve) => waiting.push(resolve))
  try {
    return await fn()
  } finally {
    // Hand the slot straight to the next in line, or free it.
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}
