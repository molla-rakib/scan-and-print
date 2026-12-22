import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError, parseBody, rateLimit } from "@/lib/api"
import { getCurrentUser } from "@/lib/auth"
import { BkashError, createPayment, queryPayment, shopBkashCredentials } from "@/lib/bkash"
import {
  MAX_COPIES,
  PAGES_PER_SHEET,
  PAPER_SIZES,
  PAPER_SIZE_LABELS,
  cleanPages,
  filePrice,
  normalizeBdPhone,
  printerDuplexes,
  printerHasPaper,
  printedSides,
  unitPrice,
} from "@/lib/constants"
import { env } from "@/lib/env"
import { cashFields, colorDuplexAllowed, paperPrices, paymentOptions, photoSheetPrice, placeOrder, shopIsOpen } from "@/lib/jobs"
import { Device, PrintJob, Shop, type OrderDoc, type PrintJobDoc, type ShopDoc } from "@/lib/models"
import { withOrderLockWait } from "@/lib/order-lock"

const fileSchema = z.object({
  id: z.string(),
  colorMode: z.enum(["bw", "color"]),
  copies: z.number().int().min(1).max(MAX_COPIES),
  // Selected pages (1-based); empty or missing means every page.
  pages: z.array(z.number().int().min(1)).max(5000).default([]),
  duplex: z.boolean().default(false),
  paperSize: z.enum(PAPER_SIZES).default("A4"),
  // Pages shrunk onto one side of a sheet (documents and scans only).
  perSheet: z.union(PAGES_PER_SHEET.map((n) => z.literal(n))).default(1),
})

const schema = z.object({
  // Print options per file. May be left out when retrying the payment of an order that was already priced.
  files: z.array(fileSchema).max(100).optional(),
  method: z.enum(["bkash", "cash"]),
  customer: z
    .object({
      name: z.string().trim().max(80),
      phone: z.string().trim().max(20),
    })
    .optional(),
  // Placed at the counter by the shop itself (signed in as the owner): cash with no customer details.
  counter: z.boolean().optional(),
})

type Body = z.infer<typeof schema>

const round = (amount: number) => Math.round(amount * 100) / 100

/**
 * Confirms the print options of every file and starts payment.
 * bKash: returns the bKash payment page URL. Cash: prints right away; the customer's name and/or phone
 * (as the shop's cash settings ask) tell the shop who owes the money.
 * Runs with the order locked (lib/order-lock.ts), so a second checkout or the bKash callback can't change
 * the order halfway through.
 */
export async function POST(request: Request, { params }: { params: Promise<{ publicId: string }> }) {
  const limited = rateLimit(request, "checkout")
  if (limited) return limited
  const { publicId } = await params
  const body = await parseBody(request, schema)
  if (!body) return jsonError("অনুরোধটি সঠিক নয়")
  const userId = body.counter ? ((await getCurrentUser())?.id ?? null) : null

  const result = await withOrderLockWait(publicId, (order) => checkout(request, order, body, userId), 5000)
  if (result.status === "missing") return jsonError("অর্ডার পাওয়া যায়নি", 404)
  if (result.status === "busy") return jsonError("অর্ডারটি এখন প্রক্রিয়া হচ্ছে। কয়েক সেকেন্ড পরে আবার চেষ্টা করুন।", 409)
  return result.value
}

async function checkout(request: Request, order: OrderDoc, body: Body, userId: string | null): Promise<Response> {
  const shop = await Shop.findById(order.shopId)
  if (!shop) return jsonError("অর্ডার পাওয়া যায়নি", 404)
  if (!["draft", "pending_payment"].includes(order.status)) return jsonError("এই অর্ডারটি আগেই জমা দেওয়া হয়েছে", 409)
  if (!shopIsOpen(shop)) return jsonError("এই দোকান এখন অর্ডার নিচ্ছে না", 403)
  // A counter order is the owner taking cash at the counter: allowed even when customers can't pay cash.
  const counter = body.method === "cash" && body.counter === true && userId === String(shop.ownerId)
  if (!counter && !paymentOptions(shop)[body.method]) return jsonError("এই দোকানে এই পেমেন্ট পদ্ধতি চালু নেই")

  const jobs = await PrintJob.find({ orderId: order._id, status: { $in: ["draft", "pending_payment"] } }).sort({ createdAt: 1 })
  if (jobs.length === 0) return jsonError("অর্ডারে কোনো ফাইল নেই। আবার ফাইল আপলোড করুন।", 410)
  const statusPage = `${env.appUrl}/j/${order.publicId}`

  // The customer already paid by bKash but its callback never reached us (closed page, lost connection):
  // place the order for what was paid instead of charging again.
  if (await settleEarlierBkashPayment(order, shop, jobs)) return NextResponse.json({ redirectUrl: statusPage })

  if (body.files) {
    const error = await priceFiles(shop, jobs, body.files)
    if (error) return jsonError(error.message, error.status)
  } else if (order.status !== "pending_payment") {
    return jsonError("অনুরোধটি সঠিক নয়")
  }

  const amount = round(jobs.reduce((sum, job) => sum + job.amount, 0))
  order.set({ amount, paymentMethod: body.method })
  for (const job of jobs) job.set({ paymentMethod: body.method })

  if (counter) {
    order.set({ customer: { name: "কাউন্টার" } })
    await Promise.all([order.save(), ...jobs.map((job) => job.save())])
    await placeOrder(order._id, ["draft", "pending_payment"])
    return NextResponse.json({ redirectUrl: statusPage })
  }

  if (body.method === "cash") {
    const fields = cashFields(shop)
    const name = fields.name ? (body.customer?.name ?? "") : ""
    const phone = fields.phone ? normalizeBdPhone(body.customer?.phone ?? "") : ""
    if (fields.name && name.length < 2) return jsonError("ক্যাশে দিতে আপনার নাম লিখুন")
    if (fields.phone && !phone) return jsonError("সঠিক মোবাইল নম্বর লিখুন (যেমন ০১৭১২৩৪৫৬৭৮)")
    // Cash orders print without payment: a script placing many would waste the shop's paper.
    const tooMany = rateLimit(request, "cashOrder")
    if (tooMany) return tooMany
    order.set({ customer: { name: name || undefined, phone: phone || undefined } })
    await Promise.all([order.save(), ...jobs.map((job) => job.save())])
    await placeOrder(order._id, ["draft", "pending_payment"])
    return NextResponse.json({ redirectUrl: statusPage })
  }

  const creds = shopBkashCredentials(shop)
  if (!creds) return jsonError("এই দোকানে বিকাশ সেটআপ করা হয়নি")
  try {
    const payment = await createPayment(creds, {
      amount,
      invoice: `SP-${order.publicId}`,
      payerReference: String(order.token),
      callbackURL: `${env.appUrl}/api/bkash/callback?order=${order.publicId}`,
    })
    order.set({ status: "pending_payment", "bkash.paymentId": payment.paymentId })
    for (const job of jobs) job.set({ status: "pending_payment" })
    await Promise.all([order.save(), ...jobs.map((job) => job.save())])
    return NextResponse.json({ redirectUrl: payment.bkashUrl })
  } catch (error) {
    if (error instanceof BkashError) return jsonError(error.message, 502)
    throw error
  }
}

/**
 * Sets each file's print options and price from what the customer picked. Returns an error to show
 * instead when an option isn't possible at this shop.
 */
async function priceFiles(shop: ShopDoc, jobs: PrintJobDoc[], files: NonNullable<Body["files"]>) {
  if (files.length !== jobs.length || jobs.some((job) => !files.some((f) => f.id === job.id))) {
    return { message: "ফাইলের তালিকা মিলছে না। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।", status: 409 }
  }
  const enabled = await Device.find({ shopId: shop._id, enabled: true }).select("color duplex paperSizes duplexSizes")
  const fail = (message: string) => ({ message, status: 400 })

  for (const job of jobs) {
    const options = files.find((f) => f.id === job.id)!

    // A photo sheet is one color A4 sheet per page at the shop's photo price; only the copies are the customer's.
    if (job.kind === "photo-sheet") {
      const price = photoSheetPrice(shop)
      if (price === null) return fail("এই দোকানে পাসপোর্ট ছবি প্রিন্ট চালু নেই")
      if (!enabled.some((d) => d.color)) return fail("এই দোকানে রঙিন প্রিন্ট পাওয়া যায় না")
      job.set({
        colorMode: "color",
        copies: options.copies,
        pages: [],
        perSheet: 1,
        printPages: job.pageCount,
        duplex: false,
        paperSize: "A4",
        pricePerPage: price,
        amount: round(price * job.pageCount * options.copies),
      })
      continue
    }
    if (options.colorMode === "color" && !enabled.some((d) => d.color)) return fail("এই দোকানে রঙিন প্রিন্ট পাওয়া যায় না")
    if (options.duplex) {
      const size = options.paperSize
      const fits = (d: (typeof enabled)[number]) => printerHasPaper(d, size) && printerDuplexes(d, size)
      if (!enabled.some(fits)) return fail(`এই দোকানে ${PAPER_SIZE_LABELS[size]} কাগজে দুই পাশে প্রিন্ট পাওয়া যায় না`)
      if (options.colorMode === "color" && (!colorDuplexAllowed(shop) || !enabled.some((d) => d.color && fits(d)))) {
        return fail("এই দোকানে রঙিন প্রিন্ট শুধু এক পাশে হয়")
      }
    }
    const paper = paperPrices(shop, options.paperSize)
    if (!paper) return fail("এই দোকানে এই কাগজের মাপ পাওয়া যায় না")

    let pages = cleanPages(options.pages, job.pageCount)
    if (options.pages.length > 0 && pages.length === 0) return fail(`"${job.fileName}" ফাইলের অন্তত একটি পৃষ্ঠা বাছুন`)
    if (pages.length === job.pageCount) pages = []
    // Several pages per sheet: for documents and scans only, and pointless for a single page.
    const selected = pages.length || job.pageCount
    // Encrypted PDFs can't be laid out by us (pdf-lib can't decrypt them); they print as they are.
    const perSheet = ["document", "scan"].includes(job.kind ?? "document") && selected > 1 && !job.encrypted ? options.perSheet : 1
    const printPages = printedSides(selected, perSheet)
    // A single page has no back side.
    const duplex = options.duplex && printPages > 1

    job.set({
      colorMode: options.colorMode,
      copies: options.copies,
      pages,
      perSheet,
      printPages,
      duplex,
      paperSize: options.paperSize,
      pricePerPage: unitPrice(paper, options.colorMode, duplex),
      amount: filePrice(paper, { ...options, duplex }, printPages),
    })
  }
  return null
}

/**
 * Places a pending bKash order whose payment bKash reports as completed (for at least the order's price).
 * Returns whether it did.
 */
async function settleEarlierBkashPayment(order: OrderDoc, shop: ShopDoc, jobs: PrintJobDoc[]) {
  const paymentId = order.bkash?.paymentId
  if (order.status !== "pending_payment" || !paymentId) return false
  const creds = shopBkashCredentials(shop)
  if (!creds) return false
  const status = await queryPayment(creds, paymentId).catch(() => null)
  if (!status?.completed) return false
  const due = round(Math.max(order.amount, jobs.reduce((sum, job) => sum + job.amount, 0)))
  if (status.amount === undefined || status.amount + 0.001 < due) {
    console.error("bKash payment completed for less than the order", order.publicId, paymentId, status.amount, due)
    return false
  }
  return Boolean(await placeOrder(order._id, ["pending_payment"], { "bkash.trxId": status.trxId, "bkash.payer": status.payer }))
}
