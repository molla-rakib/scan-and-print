import "server-only"
import mongoose, { Schema, type HydratedDocument, type InferSchemaType, type Model } from "mongoose"
import {
  ANNOUNCEMENT_TONES,
  DEFAULT_SUPPORT_MESSAGE,
  DEFAULT_SUPPORT_WHATSAPP,
  JOB_KINDS,
  JOB_STATUSES,
  PAPER_SIZES,
  SUBSCRIPTION_METHODS,
  SUBSCRIPTION_STATUSES,
} from "@/lib/constants"
import { ERROR_LOG_DAYS } from "@/lib/error-log"

const { ObjectId } = Schema.Types

function defineModel<T extends Schema>(name: string, schema: T) {
  type Doc = InferSchemaType<T>
  // In development a hot reload re-runs this file: rebuild the model so schema edits apply (a stale model
  // silently drops new fields on save). Production compiles each model once.
  if (process.env.NODE_ENV !== "production" && mongoose.models[name]) mongoose.deleteModel(name)
  return (mongoose.models[name] as Model<Doc>) ?? mongoose.model<Doc>(name, schema)
}

/* ---------------------------------- Users --------------------------------- */

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, trim: true },
    lastLoginAt: { type: Date },
    // Sessions carry the version they were issued with; raising it signs the user out everywhere.
    sessionVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
)

export const User = defineModel("User", userSchema)
export type UserDoc = HydratedDocument<InferSchemaType<typeof userSchema>>

/* ---------------------------------- Shops --------------------------------- */

const pricingSchema = new Schema(
  {
    bw: { type: Number, default: 3 },
    color: { type: Number, default: 10 },
    // Price per sheet printed on both sides (two pages). Unset means the same as one side.
    bwSheet: { type: Number },
    colorSheet: { type: Number },
    // Color prints on one side only unless the owner turns this on.
    colorDuplex: { type: Boolean, default: false },
  },
  { _id: false }
)

// An extra paper size the owner can offer (A4 always uses `pricing`).
const paperSizeSchema = (bw: number, color: number) =>
  new Schema(
    {
      enabled: { type: Boolean, default: false },
      bw: { type: Number, default: bw },
      color: { type: Number, default: color },
      // Per sheet printed on both sides; unset means the same as one side.
      bwSheet: { type: Number },
      colorSheet: { type: Number },
    },
    { _id: false }
  )

const paperSizesSchema = new Schema(
  {
    Legal: { type: paperSizeSchema(4, 12), default: () => ({}), required: true },
    A3: { type: paperSizeSchema(10, 30), default: () => ({}), required: true },
  },
  { _id: false }
)

const bkashSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    sandbox: { type: Boolean, default: true },
    username: { type: String, default: "" },
    appKey: { type: String, default: "" },
    // Encrypted with ENCRYPTION_KEY (see lib/crypto.ts).
    passwordEnc: { type: String, default: "" },
    appSecretEnc: { type: String, default: "" },
  },
  { _id: false }
)

const cashSchema = new Schema(
  {
    enabled: { type: Boolean, default: true },
    // Which customer details a cash order asks for (both required when shown). At least one stays on.
    askName: { type: Boolean, default: true },
    askPhone: { type: Boolean, default: true },
  },
  { _id: false }
)

const photoSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    // Price of one A4 sheet of photos, printed in color (on the photo printer when the shop marked one).
    sheetPrice: { type: Number, default: 40 },
  },
  { _id: false }
)

// A subscription discount the admin gives a shop: a percentage off, or a fixed monthly fee for the whole shop.
// Without `until` it never ends.
const discountSchema = new Schema(
  {
    kind: { type: String, enum: ["percent", "fixed"], required: true },
    value: { type: Number, required: true, min: 0 },
    until: { type: Date },
    note: { type: String, default: "" },
  },
  { _id: false }
)

// Set when the shop joined with another shop's referral code: who invited it, and the bonus promised then.
const referralSchema = new Schema(
  {
    shopId: { type: ObjectId, ref: "Shop", required: true },
    reward: { type: Number, required: true, min: 0 },
  },
  { _id: false }
)

const shopSchema = new Schema(
  {
    ownerId: { type: ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    address: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    // A4 prices in BDT: per page on one side, per sheet on both sides (see PaperPrices).
    pricing: { type: pricingSchema, default: () => ({}), required: true },
    // Legal and A3: offered only when enabled, each with its own prices.
    paperSizes: { type: paperSizesSchema, default: () => ({}), required: true },
    bkash: { type: bkashSchema, default: () => ({}), required: true },
    // Cash jobs print right away; the customer's name and/or phone tell the shop who owes the money.
    cash: { type: cashSchema, default: () => ({}), required: true },
    // Passport/stamp photo sheets made on the shop page: offered only when enabled, at a price per A4 sheet.
    photo: { type: photoSchema, default: () => ({}), required: true },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    discount: { type: discountSchema },
    // The code this shop shares with others (ensureReferralCode), and who invited this shop.
    referralCode: { type: String, index: { unique: true, sparse: true } },
    referral: { type: referralSchema },
    // Billing: the shop pays per enabled device.
    deviceLimit: { type: Number, default: 1 },
    paidUntil: { type: Date, required: true },
    tokenSeq: { type: Number, default: 0 },
  },
  { timestamps: true }
)

shopSchema.index({ "referral.shopId": 1 }, { sparse: true })

export const Shop = defineModel("Shop", shopSchema)
export type ShopDoc = HydratedDocument<InferSchemaType<typeof shopSchema>>

/* --------------------------- Agents (shop PCs) ---------------------------- */

const agentSchema = new Schema(
  {
    shopId: { type: ObjectId, ref: "Shop", required: true, index: true },
    machineName: { type: String, default: "" },
    version: { type: String, default: "" },
    pairingCode: { type: String, index: { unique: true, sparse: true } },
    pairingExpiresAt: { type: Date },
    tokenHash: { type: String, index: { unique: true, sparse: true } },
    pairedAt: { type: Date },
    lastSeenAt: { type: Date },
  },
  { timestamps: true }
)

export const Agent = defineModel("Agent", agentSchema)
export type AgentDoc = HydratedDocument<InferSchemaType<typeof agentSchema>>

/* ------------------------- Devices (printers/MFPs) ------------------------ */

const deviceSchema = new Schema(
  {
    shopId: { type: ObjectId, ref: "Shop", required: true, index: true },
    agentId: { type: ObjectId, ref: "Agent", required: true },
    // Name of the printer as installed in Windows.
    systemName: { type: String, required: true },
    name: { type: String, required: true },
    color: { type: Boolean, default: false },
    duplex: { type: Boolean, default: false },
    // Set by the owner: photo paper is loaded. Photo sheets go here first; other jobs avoid it when they can.
    photo: { type: Boolean, default: false },
    // Paper sizes the driver supports (of PAPER_SIZES). Empty when the agent doesn't report them.
    paperSizes: { type: [String], default: [] },
    // Paper sizes the printer can print on both sides (agent 1.2.0+). Empty: only A4, if `duplex`.
    duplexSizes: { type: [String], default: [] },
    // Only enabled devices receive jobs; enabled devices count against the shop's device limit.
    enabled: { type: Boolean, default: false },
    // Whether the printer was present in the agent's last heartbeat.
    present: { type: Boolean, default: true },
    state: { type: String, default: "idle" },
  },
  { timestamps: true }
)
deviceSchema.index({ agentId: 1, systemName: 1 }, { unique: true })

export const Device = defineModel("Device", deviceSchema)
export type DeviceDoc = HydratedDocument<InferSchemaType<typeof deviceSchema>>

/* ---------------------------------- Orders -------------------------------- */

// What the customer pays for: one or more files, one token, one payment.
const orderSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true },
    shopId: { type: ObjectId, ref: "Shop", required: true },
    token: { type: Number, required: true },
    // Payment progress only; the printing status comes from the order's jobs.
    status: { type: String, enum: ["draft", "pending_payment", "placed"], default: "draft" },
    amount: { type: Number, default: 0 },
    paymentMethod: { type: String, enum: ["bkash", "cash"] },
    // Cash orders: who to ask for the money. Which fields are asked depends on the shop's cash settings.
    customer: {
      name: { type: String, trim: true },
      phone: { type: String, trim: true },
    },
    bkash: {
      paymentId: { type: String },
      trxId: { type: String },
      payer: { type: String },
    },
    placedAt: { type: Date },
    // Set only until the order is placed; MongoDB removes abandoned drafts automatically.
    draftExpiresAt: { type: Date, index: { expires: 0 } },
    // Held while checkout or the bKash callback works on the order (lib/order-lock.ts).
    lock: {
      id: { type: String },
      until: { type: Date },
    },
  },
  { timestamps: true }
)
orderSchema.index({ shopId: 1, status: 1, createdAt: -1 })
orderSchema.index({ "bkash.paymentId": 1 }, { sparse: true })

export const Order = defineModel("Order", orderSchema)
export type OrderDoc = HydratedDocument<InferSchemaType<typeof orderSchema>>

/* -------------------------------- Print jobs ------------------------------ */

// One file of an order, printed on one device.
const printJobSchema = new Schema(
  {
    orderId: { type: ObjectId, ref: "Order", required: true, index: true },
    shopId: { type: ObjectId, ref: "Shop", required: true },
    // Copied from the order so the agent and dashboard can show it.
    token: { type: Number, required: true },
    fileKey: { type: String, required: true, unique: true },
    fileName: { type: String, required: true },
    fileSize: { type: Number, required: true },
    fileDeleted: { type: Boolean, default: false },
    pageCount: { type: Number, required: true },
    // What the file is: a document, or made by a tool on the shop page (JOB_KINDS).
    kind: { type: String, enum: JOB_KINDS, default: "document" },
    // Selected page numbers (1-based); empty means every page.
    pages: { type: [Number], default: [] },
    // A password-protected PDF: printed as it is, never laid out by the server (pages per sheet).
    encrypted: { type: Boolean, default: false },
    // Pages shrunk onto one side of a sheet (1, 2 or 4). Above 1 the server lays the pages out itself when the
    // agent downloads the file, so the agent prints the result as is.
    perSheet: { type: Number, default: 1 },
    // Sides that will print: the selected pages (or pageCount), divided by perSheet.
    printPages: { type: Number, default: 0 },
    colorMode: { type: String, enum: ["bw", "color"], default: "bw" },
    duplex: { type: Boolean, default: false },
    paperSize: { type: String, enum: PAPER_SIZES, default: "A4" },
    copies: { type: Number, default: 1 },
    // Price per page, or per sheet when printed on both sides.
    pricePerPage: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
    // Copied from the order for the dashboard's cash totals.
    paymentMethod: { type: String, enum: ["bkash", "cash"] },
    status: { type: String, enum: JOB_STATUSES, default: "draft" },
    deviceId: { type: ObjectId, ref: "Device" },
    agentId: { type: ObjectId, ref: "Agent" },
    error: { type: String },
    // Why a job was cancelled when the shop didn't do it: "expired" = not printed within QUEUE_EXPIRY_HOURS.
    cancelReason: { type: String, enum: ["expired"] },
    queuedAt: { type: Date },
    startedAt: { type: Date },
    completedAt: { type: Date },
    // Set only while a job is a draft; MongoDB removes abandoned drafts automatically.
    draftExpiresAt: { type: Date, index: { expires: 0 } },
  },
  { timestamps: true }
)
printJobSchema.index({ shopId: 1, status: 1, createdAt: -1 })
printJobSchema.index({ deviceId: 1, status: 1, queuedAt: 1 })

export const PrintJob = defineModel("PrintJob", printJobSchema)
export type PrintJobDoc = HydratedDocument<InferSchemaType<typeof printJobSchema>>

/* ------------------------- Subscription payments ------------------------- */

// Money a shop paid us, recorded by the admin when extending the subscription. The admin's
// monthly income adds these up.
// One payment from a shop to us. Every method goes pending → paid / failed / cancelled / rejected, and only
// "paid" extends the shop's paidUntil. Records made before online payments have no status: they are paid.
const subscriptionPaymentSchema = new Schema(
  {
    shopId: { type: ObjectId, ref: "Shop", required: true, index: true },
    method: { type: String, enum: SUBSCRIPTION_METHODS, default: "admin" },
    status: { type: String, enum: SUBSCRIPTION_STATUSES, default: "paid" },
    // Money received, after `creditUsed`.
    amount: { type: Number, required: true },
    // Referral bonus taken off the price (see lib/referral.ts).
    creditUsed: { type: Number },
    days: { type: Number, required: true },
    // Device count the owner chose with this payment; becomes the shop's device limit when paid.
    devices: { type: Number },
    // The shop's new end date after this payment (set when paid).
    paidUntil: { type: Date },
    paidAt: { type: Date },
    // Admin email for admin extensions and manual approvals/rejections; owner email for owner payments.
    recordedBy: { type: String, default: "" },
    submittedBy: { type: String, default: "" },
    // Manual payments: the transaction ID and number the owner sent money from. Gateways: their transaction ID.
    trxId: { type: String },
    senderNumber: { type: String },
    // Gateway reference: bKash paymentID or EPS merchantTransactionId.
    gatewayRef: { type: String, index: true },
    // Why a manual payment was rejected, or the gateway's failure message.
    note: { type: String },
  },
  { timestamps: true }
)
subscriptionPaymentSchema.index({ createdAt: -1 })
subscriptionPaymentSchema.index({ status: 1, method: 1 })

export const SubscriptionPayment = defineModel("SubscriptionPayment", subscriptionPaymentSchema)

/* ----------------------------- Referral bonuses ----------------------------- */

// Bonus a shop earned, in taka off its subscription: "reward" when a shop it invited paid for the first time,
// "welcome" for joining with someone's code. Spending is recorded on the payment (creditUsed).
const referralCreditSchema = new Schema(
  {
    // "reward:<invited shop>" or "welcome:<new shop>", so each bonus is given once.
    key: { type: String, required: true, unique: true },
    shopId: { type: ObjectId, ref: "Shop", required: true, index: true },
    kind: { type: String, enum: ["reward", "welcome"], required: true },
    amount: { type: Number, required: true, min: 0 },
    // The other shop: the one invited, or the one that invited.
    fromShopId: { type: ObjectId, ref: "Shop", required: true },
  },
  { timestamps: true }
)

export const ReferralCredit = defineModel("ReferralCredit", referralCreditSchema)

/* ----------------------------- Billing settings ----------------------------- */

// How shops pay us, set by the admin in Admin → পেমেন্ট সেটআপ. A single document (key "billing").
// Secrets are AES-256-GCM encrypted with ENCRYPTION_KEY, like shops' bKash credentials.
const billingSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "billing" },
    // Referral bonuses in taka: for the shop that invites, and for the new shop that joins with its code.
    referral: {
      type: new Schema(
        {
          enabled: { type: Boolean, default: true },
          reward: { type: Number, default: 100, min: 0 },
          welcome: { type: Number, default: 50, min: 0 },
        },
        { _id: false }
      ),
      default: () => ({}),
      required: true,
    },
    manual: {
      type: new Schema(
        {
          enabled: { type: Boolean, default: false },
          // Our numbers that owners send money to; a method shows only when its number is set.
          bkashNumber: { type: String, default: "" },
          nagadNumber: { type: String, default: "" },
          // Shown to owners above the form, e.g. "Send Money করুন, Payment নয়".
          instructions: { type: String, default: "" },
        },
        { _id: false }
      ),
      default: () => ({}),
      required: true,
    },
    bkash: {
      type: new Schema(
        {
          enabled: { type: Boolean, default: false },
          sandbox: { type: Boolean, default: true },
          username: { type: String, default: "" },
          appKey: { type: String, default: "" },
          passwordEnc: { type: String, default: "" },
          appSecretEnc: { type: String, default: "" },
        },
        { _id: false }
      ),
      default: () => ({}),
      required: true,
    },
    eps: {
      type: new Schema(
        {
          enabled: { type: Boolean, default: false },
          sandbox: { type: Boolean, default: true },
          merchantId: { type: String, default: "" },
          storeId: { type: String, default: "" },
          username: { type: String, default: "" },
          passwordEnc: { type: String, default: "" },
          hashKeyEnc: { type: String, default: "" },
        },
        { _id: false }
      ),
      default: () => ({}),
      required: true,
    },
  },
  { timestamps: true }
)

export const BillingSettings = defineModel("BillingSettings", billingSettingsSchema)
export type BillingSettingsDoc = HydratedDocument<InferSchemaType<typeof billingSettingsSchema>>

/* ------------------------------- Site settings ------------------------------- */

// Site-wide settings, set by the admin in Admin → সাধারণ. A single document (key "site").
const siteSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "site" },
    support: {
      type: new Schema(
        {
          // Our WhatsApp numbers (01XXXXXXXXX). The first is the main one, shown in the footer and help boxes;
          // /support lists them all, each with its label (e.g. "বিল ও পেমেন্ট").
          whatsapp: {
            type: [new Schema({ number: { type: String, required: true }, label: { type: String, default: "" } }, { _id: false })],
            default: () => [{ number: DEFAULT_SUPPORT_WHATSAPP, label: "" }],
          },
          // Typed into the chat when a visitor opens one of the numbers.
          message: { type: String, default: DEFAULT_SUPPORT_MESSAGE },
        },
        { _id: false }
      ),
      default: () => ({}),
      required: true,
    },
    // The banner every shop owner sees at the top of the dashboard. `version` changes whenever the content
    // changes or it is switched on again, so a new announcement shows even to owners who closed one today.
    announcement: {
      type: new Schema(
        {
          enabled: { type: Boolean, default: false },
          tone: { type: String, enum: ANNOUNCEMENT_TONES, default: "info" },
          title: { type: String, default: "" },
          message: { type: String, default: "" },
          // Optional button: a dashboard path ("/dashboard/billing") or an https:// link.
          linkUrl: { type: String, default: "" },
          linkLabel: { type: String, default: "" },
          // Hidden after this moment (the end of the chosen day in Dhaka); none = until switched off.
          endsAt: { type: Date },
          version: { type: Date },
        },
        { _id: false }
      ),
      default: () => ({}),
      required: true,
    },
  },
  { timestamps: true }
)

export const SiteSettings = defineModel("SiteSettings", siteSettingsSchema)

/* -------------------------------- Transfers -------------------------------- */

// A short session between the shop PC and a customer's phone, opened from the agent's counter window and
// joined by scanning the QR it shows. "scan": the PC sends scanned pages to the phone. "receive": the phone
// sends files to the PC. Files live in GridFS only until the session closes (TRANSFER_MINUTES at most).
const transferFileSchema = new Schema(
  {
    fileKey: { type: String, required: true },
    name: { type: String, required: true },
    size: { type: Number, required: true },
    contentType: { type: String, required: true },
    // Who added it: the shop PC (scan) or the customer (receive).
    from: { type: String, enum: ["shop", "customer"], required: true },
    // When the agent saved a customer's file on the PC (the server copy is deleted then).
    fetchedAt: { type: Date },
    deleted: { type: Boolean, default: false },
  },
  { timestamps: true }
)

const transferSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true },
    shopId: { type: ObjectId, ref: "Shop", required: true, index: true },
    agentId: { type: ObjectId, ref: "Agent", required: true },
    kind: { type: String, enum: ["scan", "receive"], required: true },
    status: { type: String, enum: ["open", "closed"], default: "open" },
    files: { type: [transferFileSchema], default: [] },
    // After this the session is closed and its files deleted (closeExpiredTransfers).
    closesAt: { type: Date, required: true, index: true },
    // MongoDB removes the record itself a day later.
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
)

export const Transfer = defineModel("Transfer", transferSchema)
export type TransferDoc = HydratedDocument<InferSchemaType<typeof transferSchema>>

/* ------------------------------ Upload pieces ------------------------------ */

// Large uploads arrive in pieces (Vercel limits request bodies to 4.5 MB). Pieces wait here until the
// final request joins them; unused ones expire after two hours.
const uploadPartSchema = new Schema({
  uploadId: { type: String, required: true },
  shopId: { type: ObjectId, ref: "Shop", required: true },
  index: { type: Number, required: true },
  data: { type: Buffer, required: true },
  createdAt: { type: Date, default: Date.now, expires: 2 * 60 * 60 },
})
uploadPartSchema.index({ uploadId: 1, index: 1 }, { unique: true })

export const UploadPart = defineModel("UploadPart", uploadPartSchema)

/* ------------------------------- Server errors ------------------------------ */

// Unexpected server errors, kept for Admin → এরর (lib/server-errors.ts, called from instrumentation.ts):
// one record per error in one place, counting its repeats. MongoDB removes it ERROR_LOG_DAYS after it
// last happened. No request bodies, headers or query strings are kept.
const serverErrorSchema = new Schema({
  fingerprint: { type: String, required: true, unique: true },
  // Where Next.js caught it: render, route, action or proxy.
  kind: { type: String, default: "" },
  // The route file, e.g. /api/public/orders/[publicId]/checkout, and the last path that hit it.
  route: { type: String, default: "" },
  path: { type: String, default: "" },
  method: { type: String, default: "" },
  message: { type: String, default: "" },
  stack: { type: String, default: "" },
  digest: { type: String, default: "" },
  // No default: the first write's `$inc` creates it.
  count: { type: Number },
  firstAt: { type: Date, required: true },
  lastAt: { type: Date, required: true, index: { expires: ERROR_LOG_DAYS * 24 * 60 * 60 } },
})

export const ServerError = defineModel("ServerError", serverErrorSchema)
