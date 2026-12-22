#!/usr/bin/env node
// End-to-end smoke test of the whole print flow and of the server's defences, run against a running server
// and a LOCAL MongoDB (it refuses any other: it writes and deletes data). It seeds its own shop, so it needs
// no Google login, and pairs a fake shop PC the way the real agent does. Both the server and the test must
// get the local MONGODB_URI (.env points elsewhere). PowerShell:
//
//   $env:MONGODB_URI="mongodb://localhost:27018/mudron-e2e?replicaSet=rs0&directConnection=true"; npm run dev
//   $env:MONGODB_URI="mongodb://localhost:27018/mudron-e2e?replicaSet=rs0&directConnection=true"; npm run test:e2e
//
// Next to a running `next dev`, test a production build on another port instead: `npm run build`, then
// `npx next start -p 3100` (same MONGODB_URI) and run the test with $env:SERVER="http://localhost:3100".
// The rate-limit check runs last and uses up this computer's pairing quota until the server restarts.

import { randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"
import { crc32, deflateSync } from "node:zlib"
import { SignJWT } from "jose"
import { GridFSBucket, MongoClient, ObjectId } from "mongodb"
import { PDFDocument } from "pdf-lib"

const SERVER = (process.env.SERVER ?? "http://localhost:3000").replace(/\/$/, "")
const MONGODB_URI = process.env.MONGODB_URI ?? ""
const CHUNK = 3.5 * 1024 * 1024

const dbHost = (() => {
  try {
    return new URL(MONGODB_URI.replace(/^mongodb:/, "http:")).hostname
  } catch {
    return ""
  }
})()
if (!["localhost", "127.0.0.1", "[::1]"].includes(dbHost)) {
  console.error("Refusing to run: MONGODB_URI must point at a local MongoDB (this test writes and deletes data).")
  process.exit(2)
}

/* --------------------------------- helpers --------------------------------- */

let failures = 0
let passes = 0
async function check(name, fn) {
  try {
    await fn()
    passes++
    console.log(`  ✔ ${name}`)
  } catch (error) {
    failures++
    console.log(`  ✘ ${name}\n      ${error.message}`)
  }
}
function expect(condition, message) {
  if (!condition) throw new Error(message)
}
const section = (title) => console.log(`\n${title}`)

async function api(method, path, { json, body, headers = {}, token } = {}) {
  const init = { method, headers: { ...headers }, redirect: "manual" }
  if (token) init.headers.authorization = `Bearer ${token}`
  if (json !== undefined) {
    init.headers["content-type"] = "application/json"
    init.body = JSON.stringify(json)
  } else if (body !== undefined) {
    init.body = body
    if (body instanceof ReadableStream) init.duplex = "half"
  }
  const response = await fetch(`${SERVER}${path}`, init)
  const type = response.headers.get("content-type") ?? ""
  const data = type.includes("json") ? await response.json().catch(() => null) : await response.arrayBuffer()
  return { status: response.status, data, headers: response.headers }
}

async function makePdf(pages, padBytes = 0) {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) doc.addPage([595.28, 841.89]).drawText(`Page ${i + 1}`, { x: 50, y: 780, size: 24 })
  // An attachment makes the file as big as needed without changing its pages.
  if (padBytes) await doc.attach(randomBytes(padBytes), "padding.bin", { mimeType: "application/octet-stream" })
  return Buffer.from(await doc.save())
}

const zlibDeflate = (data) => deflateSync(data, { level: 9 })

/** A grayscale PNG of width × height. */
function png(width, height, end = true) {
  const chunk = (type, data) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, "latin1"), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, crc])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  // Black rows with no filter; a huge image only gets its first rows (it is refused before they're read).
  const pixels = zlibDeflate(Buffer.alloc(Math.min(height, 2000) * (width + 1)))
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", pixels), ...(end ? [chunk("IEND", Buffer.alloc(0))] : [])])
}

function uploadForm(slug, file, name, extra = {}) {
  const form = new FormData()
  form.append("slug", slug)
  form.append("kind", "document")
  for (const [key, value] of Object.entries(extra)) form.append(key, value)
  form.append("file", new Blob([file], { type: "application/pdf" }), name)
  return form
}

/** Uploads like the browser: one request up to CHUNK bytes, else pieces then a joining request. */
async function upload(slug, file, name, order) {
  if (file.length <= CHUNK) return api("POST", "/api/public/orders", { body: uploadForm(slug, file, name, order ? { order } : {}) })
  const uploadId = randomBytes(16).toString("hex")
  const parts = Math.ceil(file.length / CHUNK)
  for (let index = 0; index < parts; index++) {
    const piece = file.subarray(index * CHUNK, (index + 1) * CHUNK)
    const sent = await api("POST", `/api/public/uploads?slug=${slug}&upload=${uploadId}&index=${index}`, { body: piece })
    if (sent.status !== 200) return sent
  }
  const form = new FormData()
  form.append("slug", slug)
  form.append("kind", "document")
  form.append("upload", uploadId)
  form.append("parts", String(parts))
  form.append("name", name)
  if (order) form.append("order", order)
  return api("POST", "/api/public/orders", { body: form })
}

function envValue(name) {
  try {
    const line = readFileSync(".env", "utf8").split(/\r?\n/).find((l) => l.startsWith(`${name}=`))
    return line?.slice(name.length + 1).replace(/^["']|["']$/g, "") ?? ""
  } catch {
    return ""
  }
}

/* ---------------------------------- seed ----------------------------------- */

const client = await new MongoClient(MONGODB_URI).connect()
const db = client.db()
// Any error the server logs from now on (Admin → এরর, lib/server-errors.ts) fails the last check.
const startedAt = new Date()
const now = new Date()
const slug = `e2e-${Date.now().toString(36)}`
const userId = new ObjectId()
const shopId = new ObjectId()
await db.collection("users").insertOne({ _id: userId, email: `${slug}@example.com`, name: "E2E Owner", createdAt: now, updatedAt: now })
await db.collection("shops").insertOne({
  _id: shopId,
  ownerId: userId,
  name: "E2E Print",
  slug,
  address: "Test Road",
  phone: "",
  pricing: { bw: 3, color: 10, colorDuplex: false },
  paperSizes: { Legal: { enabled: true, bw: 4, color: 12 }, A3: { enabled: false, bw: 10, color: 30 } },
  bkash: { enabled: false, sandbox: true, username: "", appKey: "", passwordEnc: "", appSecretEnc: "" },
  cash: { enabled: true, askName: true, askPhone: true },
  photo: { enabled: false, sheetPrice: 40 },
  status: "active",
  deviceLimit: 2,
  paidUntil: new Date(Date.now() + 10 * 24 * 3600 * 1000),
  tokenSeq: 0,
  createdAt: now,
  updatedAt: now,
})
const pairingCode = `E2E${randomBytes(3).toString("hex").toUpperCase()}`
await db.collection("agents").insertOne({
  shopId,
  pairingCode,
  pairingExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
  createdAt: now,
  updatedAt: now,
})
console.log(`Seeded shop /s/${slug} in ${db.databaseName}`)

let token = ""
let orderId = ""
const fileIds = []

/* ------------------------------ install + pair ------------------------------ */

section("Shop PC: pair and report printers")
await check("health check answers with the database up", async () => {
  const r = await api("GET", "/api/health")
  expect(r.status === 200 && r.data?.ok === true, `got ${r.status} ${JSON.stringify(r.data)}`)
})
await check("pairing code gives the agent a token", async () => {
  const r = await api("POST", "/api/agent/pair", { json: { code: pairingCode.toLowerCase(), machineName: "E2E-PC", version: "1.4.0" } })
  expect(r.status === 200 && r.data.token && r.data.shop.name === "E2E Print", `got ${r.status} ${JSON.stringify(r.data)}`)
  token = r.data.token
})
await check("the same code cannot be used twice", async () => {
  const r = await api("POST", "/api/agent/pair", { json: { code: pairingCode } })
  expect(r.status === 404, `got ${r.status}`)
})
await check("a wrong token is refused", async () => {
  const r = await api("POST", "/api/agent/jobs/claim", { token: "not-a-real-token" })
  expect(r.status === 401, `got ${r.status}`)
})
await check("heartbeat reports printers; new printers start switched off", async () => {
  const r = await api("POST", "/api/agent/heartbeat", {
    token,
    json: {
      machineName: "E2E-PC",
      version: "1.4.0",
      printers: [
        { systemName: "HP Color", color: true, duplex: true, paperSizes: ["A4", "Legal"], duplexSizes: ["A4"], state: "idle" },
        { systemName: "Canon Mono", color: false, duplex: false, paperSizes: ["A4"], state: "idle" },
      ],
    },
  })
  expect(r.status === 200 && r.data.devices.length === 2 && r.data.devices.every((d) => !d.enabled), `got ${JSON.stringify(r.data)}`)
  // The owner switches both on in Dashboard → ডিভাইস.
  await db.collection("devices").updateMany({ shopId }, { $set: { enabled: true } })
})
await check("shop page shows the shop", async () => {
  const response = await fetch(`${SERVER}/s/${slug}`)
  const html = await response.text()
  expect(response.status === 200 && html.includes("E2E Print"), `got ${response.status}`)
})

/* ------------------------------- customer order ------------------------------ */

section("Customer: upload files")
await check("small PDF uploads in one request and starts a draft order", async () => {
  const r = await upload(slug, await makePdf(3), "notes.pdf")
  expect(r.status === 200 && r.data.order && r.data.file.pageCount === 3, `got ${r.status} ${JSON.stringify(r.data)}`)
  orderId = r.data.order
  fileIds.push(r.data.file.id)
})
await check("large PDF (5 MB) uploads in pieces into the same order", async () => {
  const r = await upload(slug, await makePdf(2, 5 * 1024 * 1024), "big.pdf", orderId)
  expect(r.status === 200 && r.data.order === orderId && r.data.file.pageCount === 2, `got ${r.status} ${JSON.stringify(r.data)}`)
  fileIds.push(r.data.file.id)
})
await check("a file that is not a PDF or photo is refused", async () => {
  const form = new FormData()
  form.append("slug", slug)
  form.append("file", new Blob(["MZ this is not a pdf"]), "virus.exe")
  const r = await api("POST", "/api/public/orders", { body: form })
  expect(r.status === 422, `got ${r.status}`)
})
await check("one request bigger than a piece is refused before it is read", async () => {
  const r = await api("POST", "/api/public/orders", { body: uploadForm(slug, randomBytes(5 * 1024 * 1024), "huge.pdf") })
  expect(r.status === 413, `got ${r.status}`)
})
await check("an upload of unknown size (chunked) is refused", async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("--x\r\n"))
      controller.close()
    },
  })
  const r = await api("POST", "/api/public/orders", { body: stream, headers: { "content-type": "multipart/form-data; boundary=x" } })
  expect(r.status === 411, `got ${r.status}`)
})
await check("a piece above the piece size is refused", async () => {
  const r = await api("POST", `/api/public/uploads?slug=${slug}&upload=${randomBytes(16).toString("hex")}&index=0`, { body: randomBytes(CHUNK + 10) })
  expect(r.status === 413, `got ${r.status}`)
})
await check("an unknown shop takes no uploads", async () => {
  const r = await upload("no-such-shop-e2e", await makePdf(1), "a.pdf")
  expect(r.status === 404, `got ${r.status}`)
})

section("Attacker: files built to take the server down")
async function quickRefusal(file, name) {
  const started = Date.now()
  const r = await upload(slug, file, name)
  const health = await api("GET", "/api/health")
  expect(r.status === 422, `got ${r.status} ${JSON.stringify(r.data)}`)
  expect(Date.now() - started < 15000, `took ${Date.now() - started} ms`)
  expect(health.status === 200, "the server stopped answering")
  return r.data.error
}
await check("a small PDF that inflates to 200 MB is refused", async () => {
  const body = zlibDeflate(Buffer.concat([Buffer.from("5 0 << /A 1 >>"), Buffer.alloc(200 * 1024 * 1024, 0x20)]))
  const pdf = Buffer.concat([
    Buffer.from("%PDF-1.5\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"),
    Buffer.from("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\n"),
    Buffer.from(`4 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Length ${body.length} /Filter /FlateDecode >>\nstream\n`),
    body,
    Buffer.from("\nendstream\nendobj\ntrailer\n<< /Root 1 0 R /Size 6 >>\n%%EOF\n"),
  ])
  const message = await quickRefusal(pdf, "bomb.pdf")
  expect(message.includes("মেমরি"), `message: ${message}`)
})
await check("a PNG claiming 30000 × 30000 pixels is refused", async () => {
  expect((await quickRefusal(png(30000, 30000), "huge.png")).includes("অনেক বড়"), "wrong message")
})
await check("a PNG whose chunk runs past the end is refused (it used to hang the server)", async () => {
  const broken = Buffer.concat([png(10, 10, false), Buffer.from([0x7f, 0xff, 0xff, 0xff]), Buffer.from("tEXt"), Buffer.alloc(20)])
  await quickRefusal(broken, "broken.png")
})
await check("an ordinary PNG still becomes a one-page order", async () => {
  const r = await upload(slug, png(800, 600), "photo.png")
  expect(r.status === 200 && r.data.file.pageCount === 1, `got ${r.status} ${JSON.stringify(r.data)}`)
})

section("Customer: checkout (cash)")
const options = () => [
  { id: fileIds[0], colorMode: "bw", copies: 2, pages: [1, 2], duplex: false, paperSize: "A4", perSheet: 1 },
  { id: fileIds[1], colorMode: "bw", copies: 1, pages: [], duplex: true, paperSize: "A4", perSheet: 1 },
]
const customer = { name: "Rahim", phone: "০১৭১২৩৪৫৬৭৮" }
await check("a changed file list is refused", async () => {
  const r = await api("POST", `/api/public/orders/${orderId}/checkout`, { json: { method: "cash", customer, files: [options()[0]] } })
  expect(r.status === 409, `got ${r.status} ${JSON.stringify(r.data)}`)
})
await check("options no printer can do are refused (color on both sides is off)", async () => {
  const files = options()
  files[1] = { ...files[1], colorMode: "color" }
  const r = await api("POST", `/api/public/orders/${orderId}/checkout`, { json: { method: "cash", customer, files } })
  expect(r.status === 400, `got ${r.status} ${JSON.stringify(r.data)}`)
})
await check("cash needs the customer's name", async () => {
  const r = await api("POST", `/api/public/orders/${orderId}/checkout`, { json: { method: "cash", customer: { name: "", phone: customer.phone }, files: options() } })
  expect(r.status === 400, `got ${r.status}`)
})
await check("bKash is refused while the shop has it off", async () => {
  const r = await api("POST", `/api/public/orders/${orderId}/checkout`, { json: { method: "bkash", files: options() } })
  expect(r.status === 400, `got ${r.status}`)
})
await check("five checkouts at once place the order exactly once", async () => {
  const results = await Promise.all(
    Array.from({ length: 5 }, () => api("POST", `/api/public/orders/${orderId}/checkout`, { json: { method: "cash", customer, files: options() } }))
  )
  const ok = results.filter((r) => r.status === 200)
  const refused = results.filter((r) => r.status === 409)
  expect(ok.length === 1 && refused.length === 4, `statuses ${results.map((r) => r.status).join(",")}`)
  expect(ok[0].data.redirectUrl.endsWith(`/j/${orderId}`), `redirect ${ok[0].data.redirectUrl}`)
})
await check("price: 2 pages × 2 copies × ৳3 + 1 sheet both sides × ৳3 = ৳15", async () => {
  const order = await db.collection("orders").findOne({ publicId: orderId })
  expect(order.status === "placed" && order.amount === 15, `status ${order.status}, amount ${order.amount}`)
  expect(order.customer.phone === "01712345678", `phone ${order.customer.phone}`)
  expect(!order.lock, "the order lock was not released")
})
await check("routing: B/W pages go to the mono printer, both sides to the duplex one", async () => {
  const devices = await db.collection("devices").find({ shopId }).toArray()
  const name = (id) => devices.find((d) => d._id.equals(id))?.systemName
  const jobs = await db.collection("printjobs").find({ orderId: (await db.collection("orders").findOne({ publicId: orderId }))._id }).sort({ createdAt: 1 }).toArray()
  expect(jobs.every((j) => j.status === "queued"), `statuses ${jobs.map((j) => j.status)}`)
  expect(name(jobs[0].deviceId) === "Canon Mono" && name(jobs[1].deviceId) === "HP Color", `devices ${jobs.map((j) => name(j.deviceId))}`)
})
await check("status page data has no customer details", async () => {
  const r = await api("GET", `/api/public/orders/${orderId}`)
  const text = JSON.stringify(r.data)
  expect(r.status === 200 && r.data.status === "queued" && r.data.files.length === 2, `got ${r.status} ${r.data?.status}`)
  expect(!text.includes("01712345678") && !text.includes("Rahim"), "customer details leaked")
})
await check("paying again for a placed order is refused", async () => {
  const r = await api("POST", `/api/public/orders/${orderId}/checkout`, { json: { method: "cash", customer, files: options() } })
  expect(r.status === 409, `got ${r.status}`)
})

/* --------------------------------- printing --------------------------------- */

section("Shop PC: print")
let job1
let job2
await check("claim returns the first file with its options", async () => {
  const r = await api("POST", "/api/agent/jobs/claim", { token })
  job1 = r.data?.job
  expect(job1 && job1.printer === "Canon Mono" && job1.pages === "1-2" && job1.copies === 2 && job1.colorMode === "bw", JSON.stringify(r.data))
})
await check("the agent downloads the PDF", async () => {
  const r = await api("GET", `/api/agent/jobs/${job1.id}/file`, { token })
  const bytes = Buffer.from(r.data)
  expect(r.status === 200 && bytes.subarray(0, 5).toString() === "%PDF-", `got ${r.status}`)
})
await check("another shop's agent can't download it", async () => {
  const r = await api("GET", `/api/agent/jobs/${job1.id}/file`, { token: "x".repeat(43) })
  expect(r.status === 401, `got ${r.status}`)
})
await check("completed: the file is deleted from the server at once", async () => {
  const r = await api("POST", `/api/agent/jobs/${job1.id}`, { token, json: { status: "completed" } })
  const job = await db.collection("printjobs").findOne({ _id: new ObjectId(job1.id) })
  const stored = await db.collection("printFiles.files").findOne({ _id: new ObjectId(job.fileKey) })
  expect(r.status === 200 && job.status === "completed" && job.fileDeleted && !stored, `status ${job.status}, deleted ${job.fileDeleted}, stored ${Boolean(stored)}`)
})
await check("claim returns the both-sides file", async () => {
  const r = await api("POST", "/api/agent/jobs/claim", { token })
  job2 = r.data?.job
  expect(job2 && job2.printer === "HP Color" && job2.duplex === true && job2.pages === null, JSON.stringify(r.data))
})
await check("a job the PC never reports on fails after an hour (owner can reprint)", async () => {
  await db.collection("printjobs").updateOne({ _id: new ObjectId(job2.id) }, { $set: { startedAt: new Date(Date.now() - 2 * 3600 * 1000) } })
  const r = await api("GET", `/api/public/orders/${orderId}`)
  expect(r.data.status === "failed" && r.data.files[1].status === "failed", `order ${r.data.status}, file ${r.data.files[1].status}`)
})
await check("a late 'completed' report still counts", async () => {
  const r = await api("POST", `/api/agent/jobs/${job2.id}`, { token, json: { status: "completed" } })
  const status = await api("GET", `/api/public/orders/${orderId}`)
  expect(r.status === 200 && status.data.status === "completed", `report ${r.status}, order ${status.data.status}`)
})
await check("nothing left to claim", async () => {
  const r = await api("POST", "/api/agent/jobs/claim", { token })
  expect(r.status === 200 && r.data.job === null, JSON.stringify(r.data))
})

/* ------------------------------- counter order ------------------------------- */

section("Owner: counter order")
const secret = process.env.SESSION_SECRET || envValue("SESSION_SECRET")
await check("the signed-in owner places a cash order with no customer details", async () => {
  expect(secret, "SESSION_SECRET not found")
  const jwt = await new SignJWT({ email: `${slug}@example.com` })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret))
  const up = await upload(slug, await makePdf(1), "walk-in.pdf")
  const files = [{ id: up.data.file.id, colorMode: "bw", copies: 1, pages: [], duplex: false, paperSize: "A4", perSheet: 1 }]
  const anonymous = await api("POST", `/api/public/orders/${up.data.order}/checkout`, { json: { method: "cash", counter: true, files } })
  expect(anonymous.status === 400, `without the owner's session: ${anonymous.status}`)
  const r = await api("POST", `/api/public/orders/${up.data.order}/checkout`, { json: { method: "cash", counter: true, files }, headers: { cookie: `sp_session=${jwt}` } })
  expect(r.status === 200, `got ${r.status} ${JSON.stringify(r.data)}`)
})
await check("after 'log out of all devices' the old session no longer counts", async () => {
  const jwt = await new SignJWT({ email: `${slug}@example.com`, ver: 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret))
  await db.collection("users").updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } })
  const up = await upload(slug, await makePdf(1), "walk-in-2.pdf")
  const files = [{ id: up.data.file.id, colorMode: "bw", copies: 1, pages: [], duplex: false, paperSize: "A4", perSheet: 1 }]
  const r = await api("POST", `/api/public/orders/${up.data.order}/checkout`, { json: { method: "cash", counter: true, files }, headers: { cookie: `sp_session=${jwt}` } })
  expect(r.status === 400, `a revoked session placed a counter order: ${r.status}`)
})

/* --------------------------------- transfers -------------------------------- */

section("Counter transfers")
await check("receive: a phone sends a PDF, the PC fetches it, the server copy is deleted", async () => {
  const opened = await api("POST", "/api/agent/transfers", { token, json: { kind: "receive" } })
  expect(opened.status === 200 && opened.data.qrSvg.startsWith("<svg"), `open ${opened.status}`)
  const id = opened.data.id
  const form = new FormData()
  form.append("file", new Blob([await makePdf(1)], { type: "application/pdf" }), "form.pdf")
  const sent = await api("POST", `/api/public/transfers/${id}/files`, { body: form })
  expect(sent.status === 200, `send ${sent.status} ${JSON.stringify(sent.data)}`)
  const bad = new FormData()
  bad.append("file", new Blob(["MZ"]), "setup.exe")
  expect((await api("POST", `/api/public/transfers/${id}/files`, { body: bad })).status === 422, "a program was accepted")
  const state = await api("GET", `/api/agent/transfers/${id}`, { token })
  const file = state.data.files.find((f) => f.from === "customer")
  const got = await api("GET", `/api/agent/transfers/${id}/files/${file.id}`, { token })
  expect(Buffer.from(got.data).subarray(0, 5).toString() === "%PDF-", "the PC did not get the PDF")
  expect((await api("DELETE", `/api/agent/transfers/${id}/files/${file.id}`, { token })).status === 200, "ack failed")
  expect((await api("DELETE", `/api/agent/transfers/${id}`, { token })).status === 200, "close failed")
  const closed = await api("GET", `/api/public/transfers/${id}`)
  expect(closed.data.open === false, "the session is still open")
})
await check("scan: the PC sends a scan, the phone downloads it", async () => {
  const opened = await api("POST", "/api/agent/transfers", { token, json: { kind: "scan" } })
  const id = opened.data.id
  const sent = await api("POST", `/api/agent/transfers/${id}/files?name=scan%201.pdf`, { token, body: await makePdf(1) })
  expect(sent.status === 200, `send ${sent.status}`)
  const got = await api("GET", `/api/public/transfers/${id}/files/${sent.data.file.id}`)
  expect(got.status === 200 && Buffer.from(got.data).subarray(0, 5).toString() === "%PDF-", `download ${got.status}`)
  expect(got.headers.get("content-disposition")?.startsWith("attachment"), "not sent as a download")
  await api("DELETE", `/api/agent/transfers/${id}`, { token })
})

/* ---------------------------------- payments --------------------------------- */

section("Payments")
await check("a forged bKash callback changes nothing", async () => {
  const up = await upload(slug, await makePdf(1), "x.pdf")
  await db.collection("orders").updateOne({ publicId: up.data.order }, { $set: { status: "pending_payment", "bkash.paymentId": "REAL123" } })
  const r = await api("GET", `/api/bkash/callback?order=${up.data.order}&paymentID=FAKE&status=success`)
  const order = await db.collection("orders").findOne({ publicId: up.data.order })
  expect(r.status === 307 && r.headers.get("location").includes("payment=failed"), `got ${r.status} ${r.headers.get("location")}`)
  expect(order.status === "pending_payment", `order became ${order.status}`)
})

/* ---------------------------------- headers ---------------------------------- */

section("Security headers")
await check("pages can't be framed and don't reveal the framework", async () => {
  const response = await fetch(`${SERVER}/`)
  const csp = response.headers.get("content-security-policy") ?? ""
  expect(csp.includes("frame-ancestors 'none'") && csp.includes("object-src 'none'"), `CSP: ${csp}`)
  expect(response.headers.get("x-frame-options") === "DENY", "no X-Frame-Options")
  expect(response.headers.get("x-content-type-options") === "nosniff", "no nosniff")
  expect(!response.headers.get("x-powered-by"), "X-Powered-By is sent")
})

/* -------------------------------- rate limits -------------------------------- */

section("Rate limits")
await check("guessing pairing codes is stopped", async () => {
  let limited = false
  for (let i = 0; i < 25 && !limited; i++) {
    const r = await api("POST", "/api/agent/pair", { json: { code: `WRONG${i}` } })
    limited = r.status === 429 && Number(r.headers.get("retry-after")) > 0
  }
  expect(limited, "never got 429")
})

/* ------------------------------- server errors ------------------------------- */

section("Server errors")
await check("no unexpected server error during the whole run", async () => {
  const logged = await db.collection("servererrors").find({ lastAt: { $gte: startedAt } }).toArray()
  expect(logged.length === 0, logged.map((e) => `${e.kind} ${e.route}: ${e.message}`).join("; "))
})

/* ---------------------------------- cleanup ---------------------------------- */

const bucket = new GridFSBucket(db, { bucketName: "printFiles" })
for (const file of await db.collection("printFiles.files").find({ "metadata.shopId": String(shopId) }).toArray()) {
  await bucket.delete(file._id).catch(() => {})
}
for (const name of ["printjobs", "orders", "devices", "agents", "transfers", "uploadparts"]) {
  await db.collection(name).deleteMany({ shopId })
}
await db.collection("shops").deleteOne({ _id: shopId })
await db.collection("users").deleteOne({ _id: userId })
await client.close()

console.log(`\n${passes} passed, ${failures} failed`)
process.exit(failures ? 1 : 0)
