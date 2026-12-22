// Shared between server and client code.

export const JOB_STATUSES = [
  "draft",
  "pending_payment",
  "awaiting_approval",
  "queued",
  "printing",
  "completed",
  "failed",
  "cancelled",
] as const

export type JobStatus = (typeof JOB_STATUSES)[number]
export type ColorMode = "bw" | "color"
export type PaymentMethod = "bkash" | "cash"

export const ACTIVE_JOB_STATUSES: JobStatus[] = ["queued", "printing"]

/**
 * A placed file not printed within this time of being queued (waiting, or failed and never printed again)
 * is cancelled and its file deleted.
 */
export const QUEUE_EXPIRY_HOURS = 24
export const QUEUE_EXPIRY_MS = QUEUE_EXPIRY_HOURS * 60 * 60 * 1000

/**
 * A job still "printing" this long after an agent took it never got a result (the PC crashed, lost power
 * or was removed): it is marked failed, so the owner can print it again or mark it done. The agent itself
 * gives up after 10 minutes of downloading, 10 of printing and 10 of reporting.
 */
export const PRINTING_TIMEOUT_MS = 60 * 60 * 1000

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: "খসড়া",
  pending_payment: "পেমেন্টের অপেক্ষায়",
  awaiting_approval: "অনুমোদন প্রয়োজন",
  queued: "লাইনে আছে",
  printing: "প্রিন্ট হচ্ছে",
  completed: "সম্পন্ন",
  failed: "ব্যর্থ",
  cancelled: "বাতিল",
}

export const COLOR_MODE_LABELS: Record<ColorMode, string> = {
  bw: "সাদা-কালো",
  color: "রঙিন",
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bkash: "বিকাশ",
  cash: "ক্যাশ",
}

/** An agent counts as online if it checked in within this window. */
export const AGENT_ONLINE_WINDOW_MS = 45_000

export const MAX_COPIES = 50

/**
 * Uploads larger than this are sent in pieces of this size: Vercel rejects request bodies over 4.5 MB.
 * The pieces are joined on the server (see /api/public/uploads).
 */
export const UPLOAD_CHUNK_BYTES = 3.5 * 1024 * 1024

/**
 * Largest request body `POST /api/public/orders` takes: one piece-sized file plus the form around it. The
 * browser sends bigger files in pieces, so the server never holds more than this per upload request.
 */
export const MAX_ORDER_REQUEST_BYTES = UPLOAD_CHUNK_BYTES + 512 * 1024

/** Unpaid files one shop may hold at once (drafts and pieces of uploads); more means someone is flooding it. */
export const MAX_SHOP_DRAFT_BYTES = 1.5 * 1024 * 1024 * 1024

/** Random id the browser picks for a piece-by-piece upload. */
export const UPLOAD_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/

/** Files one order may hold. */
export const MAX_FILES_PER_ORDER = 20

/** Paper sizes a shop can offer. A4 is always offered; the owner turns the others on with their own prices. */
export const PAPER_SIZES = ["A4", "Legal", "A3"] as const
export type PaperSize = (typeof PAPER_SIZES)[number]
export const EXTRA_PAPER_SIZES = ["Legal", "A3"] as const satisfies readonly PaperSize[]

export const PAPER_SIZE_LABELS: Record<PaperSize, string> = {
  A4: "A4",
  Legal: "লিগ্যাল",
  A3: "A3",
}

export const SIDES_LABELS = { single: "এক পাশে", both: "দুই পাশে" } as const

/**
 * What a print job is. Everything but "document" is made on the customer's phone by a tool on the shop page
 * (NID copy, camera scan, passport photo sheet) and uploaded as an ordinary PDF.
 */
export const JOB_KINDS = ["document", "id-card", "scan", "photo-sheet"] as const
export type JobKind = (typeof JOB_KINDS)[number]

export const JOB_KIND_LABELS: Record<JobKind, string> = {
  document: "ডকুমেন্ট",
  "id-card": "NID / আইডি কার্ড কপি",
  scan: "ডকুমেন্ট স্ক্যান",
  "photo-sheet": "পাসপোর্ট ছবি",
}

/**
 * File types a customer may send to the shop PC (counter "receive" sessions): documents and pictures staff
 * open, never programs or archives that could hide one. Extension → content type.
 */
export const TRANSFER_FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  rtf: "application/rtf",
  odt: "application/vnd.oasis.opendocument.text",
  csv: "text/csv",
}

/** Pages printed on one side of a sheet, shrunk to fit (2 or 4 per sheet saves paper on lecture sheets). */
export const PAGES_PER_SHEET = [1, 2, 4] as const
export type PagesPerSheet = (typeof PAGES_PER_SHEET)[number]

/** Sides printed: the selected pages, or pages count, divided onto `perSheet` pages per side. */
export function printedSides(pages: number, perSheet: number) {
  return Math.ceil(pages / Math.max(perSheet, 1))
}

/**
 * Prices of one paper size: `bw`/`color` per printed page on one side, `bwSheet`/`colorSheet` per sheet
 * printed on both sides (two pages).
 */
export type PaperPrices = { size: PaperSize; bw: number; color: number; bwSheet: number; colorSheet: number }

/** Sheets of paper a job uses per copy: two pages per sheet when printed on both sides. */
export function sheetCount(pages: number, duplex: boolean) {
  return duplex ? Math.ceil(pages / 2) : pages
}

/** Price of one unit: a page on one side, or a sheet when printed on both sides. */
export function unitPrice(paper: PaperPrices, colorMode: ColorMode, duplex: boolean) {
  if (!duplex) return paper[colorMode]
  return colorMode === "color" ? paper.colorSheet : paper.bwSheet
}

/** Total price of a file: units (pages, or sheets for both sides) × copies × unit price. */
export function filePrice(paper: PaperPrices, options: { colorMode: ColorMode; duplex: boolean; copies: number }, pages: number) {
  const units = sheetCount(pages, options.duplex)
  return Math.round(unitPrice(paper, options.colorMode, options.duplex) * units * options.copies * 100) / 100
}

/** What a printer reported about itself (agent heartbeat). */
export type PrinterCaps = { color: boolean; duplex: boolean; paperSizes?: string[]; duplexSizes?: string[] }

/** Whether a printer takes this paper size. An empty list means the agent didn't report sizes; trust the owner then. */
export function printerHasPaper(printer: PrinterCaps, size: PaperSize) {
  return size === "A4" || !printer.paperSizes?.length || printer.paperSizes.includes(size)
}

/**
 * Whether a printer can print both sides on this paper size. Many printers duplex A4 only, so Legal/A3 need
 * the agent (1.2.0+) to have confirmed it with the driver; A4 trusts the printer's duplex flag when older
 * agents didn't report per-size support.
 */
export function printerDuplexes(printer: PrinterCaps, size: PaperSize) {
  if (!printer.duplex) return false
  if (printer.duplexSizes?.length) return printer.duplexSizes.includes(size)
  return size === "A4"
}

/**
 * Agents older than this print every page on one side of A4, so jobs that pick pages, print both sides
 * or use another paper size only go to newer agents.
 */
export const MIN_AGENT_VERSION_FOR_OPTIONS = "1.1.0"

/** A printer as routing sees it: what it reported, plus the version of the agent on its PC. */
export type RoutablePrinter = PrinterCaps & { agentVersion: string }

/** What a job asks of a printer. */
export type JobNeeds = {
  colorMode?: string | null
  duplex?: boolean | null
  paperSize?: string | null
  pages?: number[] | null
  kind?: string | null
  perSheet?: number | null
}

/** Whether a printer can print a job exactly as ordered. */
export function deviceCanPrint(device: RoutablePrinter, job: JobNeeds) {
  if (job.colorMode === "color" && !device.color) return false
  const size = (job.paperSize ?? "A4") as PaperSize
  if (!printerHasPaper(device, size)) return false
  if (job.duplex && !printerDuplexes(device, size)) return false
  // Pages laid out several per sheet are baked into the file the server sends, so they need no page options.
  const pickedPages = (job.pages?.length ?? 0) > 0 && (job.perSheet ?? 1) <= 1
  const needsOptions = Boolean(job.duplex) || size !== "A4" || pickedPages
  return !needsOptions || versionAtLeast(device.agentVersion, MIN_AGENT_VERSION_FOR_OPTIONS)
}

/**
 * One status for a whole order: payment states come from the order, printing states from its files
 * (the least finished file wins, so "printing" shows until every file is done).
 */
export function orderStatus(order: { status?: string | null }, jobs: { status?: string | null }[]): JobStatus {
  if (order.status !== "placed") return (order.status ?? "draft") as JobStatus
  const live = jobs.map((job) => job.status as JobStatus).filter((status) => status !== "cancelled")
  if (live.length === 0) return "cancelled"
  for (const status of ["printing", "queued", "awaiting_approval", "failed"] as const) {
    if (live.includes(status)) return status
  }
  return "completed"
}

/** Compares "1.2.3"-style versions (a suffix like "-dev" is ignored). */
export function versionAtLeast(version: string | null | undefined, minimum: string) {
  const parse = (v: string) => v.split("-")[0].split(".").map((part) => Number(part) || 0)
  const [a, b] = [parse(version ?? "0"), parse(minimum)]
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0)
  }
  return true
}

/** Sorted, de-duplicated page numbers within 1…pageCount. */
export function cleanPages(pages: number[], pageCount: number) {
  return [...new Set(pages.filter((p) => Number.isInteger(p) && p >= 1 && p <= pageCount))].sort((a, b) => a - b)
}

/** [1,2,3,5,7,8] → "1-3,5,7-8" (SumatraPDF's page-range format). */
export function pagesToRanges(pages: number[]) {
  const ranges: string[] = []
  for (let i = 0; i < pages.length; i++) {
    let end = i
    while (end + 1 < pages.length && pages[end + 1] === pages[end] + 1) end++
    ranges.push(end > i ? `${pages[i]}-${pages[end]}` : String(pages[i]))
    i = end
  }
  return ranges.join(",")
}

/**
 * Parses what a customer types, e.g. "1-3, 5" or "১-৩, ৫". Returns null if it can't be read.
 * Pages beyond the document are dropped.
 */
export function parsePageRanges(input: string, pageCount: number): number[] | null {
  const ascii = input.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).replace(/[–—]/g, "-")
  const pages: number[] = []
  for (const part of ascii.split(/[,\s]+/).filter(Boolean)) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part)
    if (!match) return null
    const start = Number(match[1])
    const end = Number(match[2] ?? match[1])
    if (start < 1 || end < start) return null
    for (let p = start; p <= Math.min(end, pageCount); p++) pages.push(p)
  }
  return cleanPages(pages, pageCount)
}

/** Bangla summary of a page selection: "সব পৃষ্ঠা" or "১-৩, ৫". An empty list means every page. */
export function formatPageSelection(pages: number[], pageCount: number) {
  if (pages.length === 0 || pages.length === pageCount) return "সব পৃষ্ঠা"
  return pagesToRanges(pages)
    .split(",")
    .map((range) => range.split("-").map(Number).map(formatNumber).join("-"))
    .join(", ")
}

// The Windows print agent, published by agent/release.ps1. It installs itself when run.
export const AGENT_DOWNLOAD_URL = "/downloads/Mudron.exe"

/** Formats a number with Bangla digits, e.g. 120 → "১২০". */
export function formatNumber(value: number) {
  return value.toLocaleString("bn-BD", { maximumFractionDigits: 2 })
}

export function formatTaka(amount: number) {
  return `৳${formatNumber(amount)}`
}

export function formatToken(token: number) {
  return `#${formatNumber(token)}`
}

export function formatDateTime(value: Date | string) {
  return new Date(value).toLocaleString("bn-BD", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" })
}

export function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString("bn-BD", { dateStyle: "medium", timeZone: "Asia/Dhaka" })
}

/**
 * Normalises a Bangladeshi mobile number ("+880 1712-345678", "০১৭১২৩৪৫৬৭৮" …) to "01712345678".
 * Returns null if it is not a valid mobile number.
 */
export function normalizeBdPhone(input: string): string | null {
  const ascii = input.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
  const digits = ascii.replace(/[\s\-()]/g, "").replace(/^\+?88/, "")
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null
}

/* ------------------------- Subscription payments ------------------------- */

/** How a shop paid us: extended by the admin, sent by hand (bKash / Nagad) or through a gateway. */
export const SUBSCRIPTION_METHODS = ["admin", "manual_bkash", "manual_nagad", "bkash", "eps"] as const
export type SubscriptionMethod = (typeof SUBSCRIPTION_METHODS)[number]

export const SUBSCRIPTION_STATUSES = ["pending", "paid", "failed", "cancelled", "rejected"] as const
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number]

export const SUBSCRIPTION_METHOD_LABELS: Record<SubscriptionMethod, string> = {
  admin: "অ্যাডমিন",
  manual_bkash: "বিকাশ (Send Money)",
  manual_nagad: "নগদ (Nagad)",
  bkash: "বিকাশ পেমেন্ট",
  eps: "EPS",
}

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  pending: "যাচাই চলছে",
  paid: "সফল",
  failed: "ব্যর্থ",
  cancelled: "বাতিল",
  rejected: "প্রত্যাখ্যাত",
}

/** Months an owner can pay for at once; a month is 30 days. */
export const BILLING_MONTHS = [1, 3, 6, 12] as const

/** Days before the end date that the dashboard warns (orange), and when owners may pick a new device count. */
export const RENEW_NOTICE_DAYS = 5
/** Free days after the end date during which printing still works (red warning). */
export const GRACE_DAYS = 5
/** Most devices an owner can pay for at once; more through us. */
export const MAX_BILLING_DEVICES = 20

export type ShopDiscount = { kind: "percent" | "fixed"; value: number }

/**
 * Monthly fee for `devices` devices at `deviceFee` each, after the shop's admin-given discount. A fixed
 * discount is a fixed fee for the whole shop, whatever the device count. Whole taka; never above full price.
 */
export function monthlyFeeFor(deviceFee: number, devices: number, discount: ShopDiscount | null) {
  const base = Math.max(devices, 1) * deviceFee
  if (!discount) return base
  const fee = discount.kind === "percent" ? base * (1 - Math.min(discount.value, 100) / 100) : discount.value
  return Math.max(0, Math.min(base, Math.round(fee)))
}
export type BillingMonths = (typeof BILLING_MONTHS)[number]

/** Percent off the subscription when paying several months at once. */
export const BILLING_MONTH_DISCOUNTS: Record<BillingMonths, number> = { 1: 0, 3: 5, 6: 10, 12: 15 }

/** What the owner pays for `months` months at `monthlyFee` (the shop's fee from `monthlyFee(shop)`), after the plan discount. */
export function billingAmount(monthlyFee: number, months: number) {
  const percent = BILLING_MONTH_DISCOUNTS[months as BillingMonths] ?? 0
  return Math.round(monthlyFee * months * (1 - percent / 100))
}
export const DAYS_PER_MONTH = 30

/** At most this share of one subscription payment can be paid with referral bonus; the rest stays for the next one. */
export const REFERRAL_MAX_PERCENT = 50

/** How much referral bonus goes into a payment of `price` when the shop has `available` left. Whole taka. */
export function referralCreditFor(price: number, available: number) {
  return Math.max(0, Math.min(Math.floor(available), Math.floor((price * REFERRAL_MAX_PERCENT) / 100)))
}

/* ------------------------------ Support contact ------------------------------ */

// Our WhatsApp numbers are set in Admin → সাধারণ (SiteSettings.support, read with getSupportContacts()).

/** The support number a new database starts with, and the fallback if none is saved. */
export const DEFAULT_SUPPORT_WHATSAPP = "01521505130"
/** Text the customer's WhatsApp starts the chat with, so support messages stand out from other chats. */
export const DEFAULT_SUPPORT_MESSAGE = "আসসালামু আলাইকুম, মুদ্রণ সাপোর্ট দরকার।"
export const MAX_SUPPORT_NUMBERS = 5

/** "01521505130" → "+880 1521-505130", in English digits so it is easy to type into WhatsApp. */
export function formatWhatsApp(number: string) {
  return `+880 ${number.slice(1, 5)}-${number.slice(5)}`
}

/** A wa.me link that opens a chat with `number`, with `message` already typed in. */
export function whatsAppHref(number: string, message = "") {
  const text = message.trim() ? `?text=${encodeURIComponent(message.trim())}` : ""
  return `https://wa.me/880${number.slice(1)}${text}`
}

/* ------------------------------- Announcement ------------------------------- */

// A banner the admin shows to every shop owner at the top of the dashboard (Admin → সাধারণ). Owners can
// close it, and it comes back the next day (Dhaka time) until it is switched off or its end date passes.

export const ANNOUNCEMENT_TONES = ["info", "success", "warning", "urgent"] as const
export type AnnouncementTone = (typeof ANNOUNCEMENT_TONES)[number]
export const ANNOUNCEMENT_TONE_LABELS: Record<AnnouncementTone, string> = {
  info: "তথ্য",
  success: "সুখবর",
  warning: "সতর্কতা",
  urgent: "জরুরি",
}
export const ANNOUNCEMENT_TITLE_MAX = 80
export const ANNOUNCEMENT_MESSAGE_MAX = 400

/** Today's date in Dhaka as "YYYY-MM-DD". */
export function dhakaDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(date)
}
