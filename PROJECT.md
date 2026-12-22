# Project Tracker — মুদ্রণ (Mudron)

Living document: the goal, the decisions behind the design, what is done, and what comes next.
Update it whenever a feature lands, a decision changes, or a question gets answered.

_Last updated: 2026-12-22_

---

## 1. Goal

Make printing in Bangladeshi print/photocopy shops automatic.

Today a shop owner receives files by pen drive, email or WhatsApp, opens them, prints by hand and collects
money. We replace that with:

> Customer scans the shop's QR code → uploads a PDF → picks B/W or color + copies → pays (bKash or cash)
> → the job prints automatically on the right machine → customer collects pages with a token number.

**Business model:** shop owners pay **৳300 per enabled device per month** (printer or photocopy machine).
New shops get a free trial (`TRIAL_DAYS`, default 14 days, `TRIAL_DEVICE_LIMIT` devices).
Customer payments go **directly to the shop's own bKash merchant account**, never through us.

### Roles

| Role | How they sign in | What they do |
|---|---|---|
| Admin (us) | Google, email listed in `ADMIN_EMAILS` | Manage shops, device limits, subscriptions, suspend shops |
| Shop owner | Google | Connect PCs/printers, set prices, bKash + cash settings, collect cash at the counter, print the QR poster |
| Customer | No login | Upload, pay, follow the job live |

---

## 2. How the whole system works

```
Customer phone ──upload──► Next.js ──► MongoDB GridFS (temporary file storage)
      │                        ▲ download
      ▼                        │
Website + API (Next.js) ◄── polls ── Print Agent (Windows app on shop PC) ──► Printers / copiers
      │
   MongoDB
```

The system has two pieces of software, both built by us:

1. **Website and API.** The customer pages, owner dashboard, admin panel and the API the agent uses. *(Built.)*
2. **Print agent.** A small Windows program on the shop's PC. It reports the installed printers, picks up
   paid jobs, prints them through the normal Windows printer drivers, and reports the result. *(Core built
   in Rust in `agent/`; tray, installer and auto-update still to do. `scripts/dev-agent.mjs` is a fake
   version for testing.)*

Why an agent is needed: a website cannot reach a printer inside a shop. The agent runs next to the printers
and connects out to our server. Because it prints through Windows drivers, any printer or digital copier
that Windows can print to will work.

---

## 3. Key decisions (and why)

| Decision | Why |
|---|---|
| Build our own print agent (not PrintNode etc.) | Full control (pairing, cash-approval popups, branding). No per-printer fee eating into the ৳300/device. The server API already exists. |
| Agent in **Rust** (switched from Go on 2026-11-05) | The dev machine is already set up for Rust. Single small `.exe` (~2–5 MB), Microsoft's official `windows` crate for the printer APIs, fewer antivirus false positives than Go binaries, and the Bangla cash popup can be built with Tauri. Can still target Linux/Raspberry Pi later. |
| Agent is an **auto-start tray app** in the user's session, not a Windows service (decided 2026-11-06) | One program that can show the tray icon and cash popup itself and prints to printers installed for that user. Trade-off: it only runs while someone is logged in. |
| Shop PCs need **Windows 10 or newer** (decided 2026-11-06) | Current Rust and WebView2 support it out of the box; the popup is HTML (tao + wry + tray-icon, the libraries under Tauri) so Bangla renders like the website. |
| Print through Windows drivers | Supports essentially every printer/MFP brand. Pure analog copiers (no print port) cannot be supported. |
| Each shop connects **its own bKash merchant (Tokenized Checkout / PGW)** | Money goes straight to the shop. Collecting payments for shops would require a Bangladesh Bank license. |
| **Cash orders print immediately**; name + mobile number required (changed 2026-11-07, was mandatory owner approval) | Approving every cash order annoyed shop owners. Shops without PGW access can still operate. Trade-off: someone could order from home without paying; the required name and phone make every cash job traceable, and the dashboard chimes with who owes how much. |
| **Google login only** (no email OTP) | Simplest for owners, and no email infrastructure is needed. |
| Customers do **not** log in | Lowest friction at the counter. A random job link + token number identifies the order. |
| **MongoDB** (replica set), files in **GridFS** | The replica set enables transactions. PDFs are only kept until printed, so GridFS replaces MinIO (one less service; MinIO images are discontinued). |
| Delete files right after printing (+ 1-day storage expiry) | Customers print NIDs and certificates, so privacy matters. |
| **Polling** for live updates (MVP) | Simple and reliable. WebSocket can replace it later if needed. |
| UI fully in **Bangla** | Target users. Noto Sans Bengali font for everything, Bangla digits, "ক্যাশ" not "নগদ" (competitor brand). |

---

## 4. Status

### ✅ Done: Phase 1, web platform MVP (2026-11-03 → 11-04)

- [x] Docker Compose: MongoDB replica set only (PDFs in GridFS, swept after 1 day)
- [x] Google OAuth login (PKCE), 30-day session, session-aware landing page and `/login` redirect
- [x] Landing page: hero, how it works, features, requirements, pricing, FAQ, mobile menu
- [x] Shop onboarding (name, link/slug, address, phone)
- [x] Customer flow `/s/[slug]`: direct-to-storage PDF upload with progress, page counting, B/W/color, copies, live price
- [x] Job status page `/j/[id]`: token, live status (queue position → printing → done), retry payment
- [x] bKash Tokenized Checkout per shop: encrypted credentials, verified on save, callback + execute + status fallback
- [x] Cash mode: prints right away with the customer's name + phone (approval removed 2026-11-07); dashboard chimes on new cash orders
- [x] Automatic printer routing (color vs B/W, least busy, re-route when a PC goes offline)
- [x] Agent API: pair, heartbeat, claim job, report result
- [x] Owner dashboard: overview stats + setup checklist, orders (approve/cancel/reprint/mark done), devices
      (pair PC, enable/disable, rename, color/B&W), settings (profile, prices, cash, bKash), printable QR poster
- [x] Device-based licensing (enabled devices ≤ shop's device limit) and trial period
- [x] Admin panel: all shops, extend subscription, device limit, suspend/activate
- [x] Dev agent script (`npm run dev:agent`) for end-to-end testing without a printer
- [x] Royal blue theme, colorful dashboard, fully responsive on mobile
- [x] Tested end-to-end: upload → cash → approve → routed to color printer → printed → file deleted

### 🔜 Next: Phase 2, Windows print agent (Rust)

Code lives in `agent/` (see `agent/README.md`). Release with `agent/release.ps1`, which publishes
`public/downloads/Mudron.exe` + `agent.json`. Since 1.3.0 it is built for `https://mudron.org` (1.0.0–1.2.0 were
`ScanAndPrintAgent.exe` for `https://scan-and-print.vercel.app`).

- [x] Pairing: `mudron pair <CODE>`, token saved encrypted with Windows DPAPI
- [x] Enumerate installed Windows printers + detect color/duplex capability and state (offline, paper out, …);
      fax / print-to-file printers are not offered
- [x] Heartbeat every ~30 s; poll for jobs every ~3 s; back off and reconnect after internet loss;
      stops with a clear message when the PC is removed in the dashboard
- [x] Download the PDF and print it with B/W or color and copies applied via SumatraPDF CLI; PDF deleted
      from the PC right after *(code done; not yet tested on a real printer)*
- [x] Report completed / failed (Bangla error message shown in the dashboard), retried through short outages
- [ ] Test on a real printer with SumatraPDF next to the agent (B/W, color, copies)
- [x] Tray app that starts with Windows (HKCU Run key, turned on at first pairing, toggle in the menu): status
      icon + menu (online/offline, printers, cash orders, open dashboard, re-pair, log file, quit), first-run
      pairing window, single instance; clicking the shortcut while running brings it forward. Release builds
      have no console window. *(Tested on the dev PC)*
- [x] Status window on the shop PC (tray click / shortcut): online state, shop, printers, last job, version.
      (Replaced the cash-approval popup, removed 2026-11-07 because cash orders no longer need approval.)
- [x] Installer: the downloaded exe installs itself per user (no admin) to `%LOCALAPPDATA%\Programs\Mudron`,
      Start Menu + desktop shortcuts, Settings → Apps entry with uninstall (removes everything incl. saved token).
      "এজেন্ট ডাউনলোড" button + link in the pairing dialog on Dashboard → ডিভাইস. *(Tested install/uninstall)*
- [x] SumatraPDF served from `public/downloads/` and downloaded by the agent on first start (SHA-256 pinned)
- [x] Auto-update: checks `/downloads/agent.json` 2 min after start then every 6 h, verifies SHA-256, finishes
      the current job, replaces itself and restarts. *(Tested 1.0.0 → 1.0.1)*
- [x] App icon + version info embedded in the exe
- [ ] Code-signing certificate so Windows does not show the "unknown publisher" warning

### 🔜 Phase 2.5: More print options + settings redesign (agreed 2026-11-10)

- [x] Settings split into sections with their own menu: দোকানের তথ্য, প্রিন্টের দাম, পেমেন্ট
      (`/dashboard/settings`, `/pricing`, `/payment`; scrollable tabs on phones)
- [x] Cash: owner switches for asking the customer's name and/or mobile number (shown = required; at least one on)
- [x] Page selection: page previews with a checkbox on each (plus all/none and typed ranges like "১-৩, ৫"); price counts selected pages only
- [x] Both sides (duplex), priced per sheet (2 pages = 1 sheet, odd last page = full sheet); the owner sets the sheet price per size (default = one-side price). Color is one side only unless the owner turns on color both sides; hidden when no enabled printer can duplex
- [x] Paper size A4 / Legal / A3: A4 always on; the owner turns on Legal/A3 with their own prices (Settings → প্রিন্টের দাম).
      Agent 1.1.0 reports each printer's sizes; jobs only go to printers that support them
- [x] Several files in one order (one payment + token), each file with its own color, copies, pages, sides and size.
      New `Order` model; each file is a print job routed on its own. `npm run migrate:orders` moves old jobs
- [x] JPG/PNG upload, converted to a one-page A4 PDF on the server. Word (DOC/DOCX) skipped for now; customers save as PDF.
- [x] Agent 1.1.0 (code): page ranges, duplex and paper size via SumatraPDF `-print-settings`; reports paper sizes.
      Jobs needing these options only go to agents ≥ 1.1.0 (older ones would print every page on A4)
- [ ] Release agent 1.1.0 (`agent/release.ps1` on Windows) and run `npm run migrate:orders` on the production database
- [ ] Test page ranges, duplex and Legal/A3 on a real printer
- [ ] Release agent 1.2.0 (Legal/A3 both-sides fix) with `agent/release.ps1`; confirm with the shop that reported it
- [x] Agent 1.3.1 (code): both sides set through the driver's PrintTicket while SumatraPDF prints (`agent/src/job_defaults.rs`)
- [ ] Release agent 1.3.1 and confirm a 4-page both-sides job prints on 2 sheets on the shop's printer

### 📋 Phase 2.6: Shops pay their subscription online (planned 2026-11-11)

Today the admin extends `paidUntil` by hand. Owners will pay from **Dashboard → বিল** with any method the admin
has turned on. Follow each provider's official API guide; no extra abstraction beyond what three methods need.

**One flow for every method** (`SubscriptionPayment`, extended with `method`, `status`, `months`, `trxId`,
`gatewayRef`, `submittedBy`):

```
pending ──► paid       (only this extends paidUntil and counts in "এই মাসের আয়")
        ├─► failed
        └─► cancelled / rejected
```

- Gateways (bKash, EPS): create payment → owner redirected → callback → **verify with the gateway's status API**
  before marking paid. Callbacks are idempotent (only act on `pending`), like the shop bKash callback.
- Manual: owner sends money to our number and submits TrxID + sender number + amount → admin approves or rejects.

Tasks:

- [x] Owner billing page `/dashboard/billing` (sidebar "বিল ও পেমেন্ট"): paid until, device limit × fee, pick months
      (1/3/6/12), method, history; reminder banner on the overview ~5 days before expiry
- [x] Admin → পেমেন্ট সেটআপ (`/dashboard/admin/payment-setup`): turn each method on/off; our bKash / Nagad numbers for
      manual payments; bKash and EPS merchant credentials (encrypted with `ENCRYPTION_KEY`, verified on save)
- [x] Manual bKash / Nagad payment + admin approval queue (Admin → পেমেন্ট, with a pending count on the tab)
- [x] bKash Tokenized Checkout with our own merchant account (reuse `lib/bkash.ts`) *(code done; untested until we have credentials)*
- [x] EPS gateway (https://eps.com.bd/): `lib/eps.ts` (GetToken → InitializeEPS → CheckMerchantTransactionStatus,
      `x-hash` = Base64 HMAC-SHA512). *(Code done from EPS's published flow; untested until we have sandbox credentials —
      check field names against EPS's official guide when the account arrives)*
- [ ] Test bKash and EPS with sandbox credentials, then switch them to live
- [ ] Manual "মেয়াদ বাড়ান" stays for special cases
- Wording: label Nagad as "নগদ (Nagad)" so it isn't confused with cash ("ক্যাশ")

Waiting on the owner: our bKash PGW merchant approval, EPS merchant account, our bKash/Nagad receiving numbers.

### ✅ Phase 2.7: Customer self-service tools + counter mode (built 2026-11-22)

Goal: the shop owner does everything from Mudron, with no outside services (no Telegram/WhatsApp/email). Word to PDF
was dropped on purpose. Image work runs in the customer's browser, so raw NID photos never reach the server.

- [x] Shop page "আরও সেবা" tiles (`features/shop-order/components/tools/`); each tool hands the order a finished PDF with a
      job `kind` (`id-card`, `scan`, `photo-sheet`), shown in the dashboard and on the status page
- [x] **NID / আইডি কার্ড কপি**: front/back photos, automatic corner detection + drag to fix, straightening, color/grey/photocopy
      look, true ID-1 size (85.6 × 54 mm) or 1.5×, 1–8 copies per A4 with cut lines, optional "শুধুমাত্র … জন্য" stamp
- [x] **ক্যামেরা স্ক্যান**: photos of pages → straightened, cleaned PDF (photocopy look by default), print or download
- [x] **পাসপোর্ট ছবি**: crop with a face guide, background white/blue (MediaPipe selfie segmenter, served from
      `public/mediapipe/`), passport/visa/US sizes + stamp photos on one A4. Owner turns it on with a price per sheet
      (Settings → প্রিন্টের দাম); devices can be marked "ফটো প্রিন্টার" and photo sheets route there first
- [x] **ফর্মের ছবি ও সই**: 300×300 photo and 300×80 signature under the form's KB limit (Teletalk preset or custom); free download
- [x] **২/৪ পৃষ্ঠা এক পাতায়** for documents and scans: priced per printed side; the server lays the pages out when the agent
      downloads the file (`pagesPerSheetPdf` in `lib/pdf.ts`), so every agent version prints it
- [x] **কাউন্টার অর্ডার**: button on প্রিন্ট অর্ডার opens `/s/<slug>?counter=1`; for the signed-in owner it is cash with no customer
      details (pen-drive files, walk-ins without a smartphone), recorded like every other order
- [x] **Counter transfers** (agent 1.4.0, `Transfer` model, `lib/transfers.ts`, `/t/[id]`): scan to the customer's phone by QR
      (agent watches `Documents\Mudron\Scans`, deletes each scan once sent) and receive the customer's files into
      `Documents\Mudron\Inbox` (allow-listed document/picture types only). Sessions close after 30 min and delete their files
- [x] Verified: tsc, lint, `next build`, 39 scripted API checks against a local test database, and the four tools in the browser
- [x] Agent exe no longer needs the Visual C++ runtime (code): fixes "VCRUNTIME140_1.dll was not found" on some shop PCs
- [ ] **Release agent 1.4.0 with that fix** (the published 1.3.1 still has the problem) and confirm on a PC that showed the error
- [ ] Release agent 1.4.0 (`agent/release.ps1`) and try the counter window on a real shop PC with a copier's Scan to Folder
- [ ] Check NID true size with a ruler on a real printer; try background removal with real selfies on cheap Android phones
- [ ] Confirm the passport/stamp sizes pilot shops actually use (presets in `features/shop-order/hooks/use-photo-tool.ts`)

### ✅ Phase 2.8: Referral bonus

- [x] Invite link `/r/<code>` + code, `/dashboard/referral` (share, balance, invited shops), code field in onboarding
- [x] New shop: ৳50 on joining. Inviting shop: ৳100 after the new shop's first real payment. Both set in Admin → পেমেন্ট সেটআপ
- [x] Bonus comes off the next bill by itself (at most 50% of it, the rest carries over), also in the admin's "মেয়াদ বাড়ান"
- [ ] Confirm the bonus amounts (৳100 / ৳50) and the 50% cap before deploying: referrals are on by default

### 📋 Phase 3: Production launch

- [ ] Choose hosting (VPS) + domain; production Docker Compose (Next.js, MongoDB with auth)
- [ ] Set production `APP_URL`, Google OAuth redirect/origin
- [ ] Switch to bKash live credentials per shop (after each shop's PGW approval)
- [x] Deploy button on GitHub Actions (manual, `main` only)
- [ ] Set up its SSH key and `DEPLOY_SSH_KEY` secret (`deploy/README.md`) and do the first deploy with it
- [ ] Backups for MongoDB: install the nightly `deploy/backup.sh` in root's crontab once and copy dumps off the VPS now and then (`deploy/README.md` → Backups)
- [ ] Pilot with 1–3 real shops; test with their actual printers/copiers

### 🎯 Maturity: 8.7 / 10 today, goal 9+ (reviewed 2026-12-22)

Code, features, security and performance are at 9. Reliability and operations are at 8; what they still need
is outside the code: a real shop printer, bKash/EPS sandbox runs, and setting up the backups and alert emails
on the VPS and GitHub.

| Area | Score | Why |
|---|---|---|
| Code quality & structure | 9 | Pure logic (pricing, routing, order status, rate and file limits) in modules with unit tests; shared guards (`lib/rate-limit.ts`, `lib/order-lock.ts`, `lib/file-limits.ts`) instead of per-route code; docs and tracker current |
| Features | 9 | Full flow (upload → pay → route → print), multi-file, print options, counter tools and transfers, billing, discounts, referral, support, announcements; sign out of all devices |
| Security | 9 | Per-IP rate limits on every public endpoint; uploads refused by size before they are read; per-shop storage cap; crafted PDFs/PNGs can't exhaust memory or hang the server; checkout and bKash callback lock the order and need a gateway amount at least the price; EPS failures only on a final status; security headers (CSP frame-ancestors, HSTS, nosniff, Referrer/Permissions-Policy, COOP); sessions revocable; `npm audit` clean. Not 10: agent updates aren't signed and the exe isn't code-signed |
| Performance (current scale) | 9 | Queue upkeep at most every 15 s per shop instead of on every 3 s agent poll; orphan files also swept from uploads; at most 2 heavy file jobs at once. Fine for hundreds of shops on the current VPS |
| Reliability & testing | 8 | 55 unit tests and a 42-check end-to-end test, **both in CI on every push**: the e2e job builds the app, runs it like the Docker image next to MongoDB 8.0 and covers pairing, uploads, attacks, checkout races, routing, printing, expiry, transfers, forged payments, headers, rate limits and sessions, then fails if the server logged any unexpected error. 189 malformed/hostile API requests (broken JSON, wrong types, `$ne`/`$gt` operators, odd ids and tokens) crash nothing. Jobs stuck in "printing" fail after an hour; late reports still count. Not 9: never run on a real shop printer; bKash/EPS never run against their sandboxes |
| Operations | 8 | `/api/health` (app + database) drives Docker's healthcheck, the deploy's wait and a 15-minute uptime alert; a deploy whose new version isn't healthy **goes back to the previous image by itself**; server errors are kept 14 days in Admin → এরর (with a 24-hour count on the tab) instead of only in a log that every deploy resets; nightly backup script with restore steps; container logs capped. Not 9: the backup cron isn't installed and nothing is copied off the VPS; failed-workflow emails aren't confirmed on |

To reach 9+ (in order):

- [ ] Test on a real shop PC + printer: B/W, color, copies, pages, both sides, Legal/A3 (biggest risk) → pilot-ready
- [x] Nightly MongoDB backups without customer files (`deploy/backup.sh`) and an uptime alert (`.github/workflows/uptime.yml`)
- [ ] Install the backup cron on the VPS, copy dumps off it now and then, and turn on GitHub's failed-workflow emails (`deploy/README.md` → Backups, Alerts)
- [x] Error log for app errors: `instrumentation.ts` keeps them in MongoDB, Admin → এরর lists them with a count on the tab (no push notification; add email/Telegram later if needed)
- [x] End-to-end test in CI on every push, against a production-style build and MongoDB 8.0
- [x] A failed deploy goes back to the previous version by itself (`deploy/deploy.sh`)
- [x] Automated tests for money and routing: `filePrice`, `monthlyFee`/discounts, `deviceCanPrint`, order status, job expiry (unit + end-to-end, CI)
- [x] Rate limiting on public upload/order endpoints
- [x] Lighter agent polling: `rebalanceQueue` / `expireStaleJobs` at most every 15 s per shop (`maintainShopQueue`)
- [ ] Release agent 1.4.0 (VCRUNTIME fix) from a PC with Rust and the VS C++ Build Tools
- [ ] Code-signing certificate for the agent, and signed agent updates
- [ ] Test bKash and EPS with sandbox credentials
- [x] Health checks (`/api/health`), capped logs, documented restore from backup

### 💡 Backlog / later ideas

- [ ] ~~Shop owners pay our subscription online~~ → planned as Phase 2.6
- [ ] bKash refund for failed or cancelled paid jobs (currently handled manually)
- [ ] WebSocket live updates instead of polling
- [ ] More print options: page range, duplex, paper size
- [ ] Printer health (paper/toner) via SNMP for network printers
- [ ] Reports: daily/monthly income per shop, export
- [ ] Raspberry Pi / Linux agent (CUPS) for shops without a Windows PC

---

## 5. Open items waiting on the owner

- [ ] bKash sandbox credentials to test payments end-to-end
- [ ] Decide which Google account(s) are admin (`ADMIN_EMAILS` in `.env`)
- [ ] Domain name + hosting choice (Phase 3)
- [ ] Code-signing certificate purchase (before giving the agent to real shops; until then SmartScreen shows
      "Windows protected your PC" → More info → Run anyway)
- [ ] Test the agent on a real shop PC + printer (B/W, color, copies)

---

## 6. Change log

| Date | Change |
|---|---|
| 2026-11-03 | Project idea discussed. Architecture, stack and key decisions agreed. Docker infra + full web MVP built. |
| 2026-11-04 | Switched email OTP → Google login. Full Bangla UI (Anek Bangla). Royal blue theme, more spacing, colorful dashboard, mobile fixes. "ক্যাশ" wording, bKash logo. Session-aware landing/login. Decided to build our own print agent in Go. Exact npm versions (`.npmrc` save-exact). Replaced MinIO with MongoDB GridFS; docker-compose is MongoDB only. |
| 2026-11-05 | Print agent language changed from Go to Rust (dev machine already set up for Rust). Built the core Rust agent (`agent/`): pairing, printer detection, heartbeat/poll loop with reconnect, download + SumatraPDF printing, result reporting. Tested end-to-end in dry-run mode against the local server (pair → heartbeat → claim → download → completed → file deleted; removed PC → agent stops). 1.5 MB release exe. |
| 2026-11-06 | Decided: auto-start tray app, Windows 10+. Built the tray app (status icon + menu, pairing window, start with Windows, log file) and the cash-approval popup, plus the agent approvals API on the server. Release exe 1.9 MB. |
| 2026-11-07 | Landing page redesigned with a print-shop identity (CMYK accents, paper texture, live-queue ticker, before/after, bento features, receipt-style pricing; hero shows a printer feeding out the order slip with token, QR poster and cash-alert note). Admin panel moved into the dashboard at `/dashboard/admin` (`/admin` redirects; sidebar works for admins without a shop). Fixed the sidebar profile menu crash (Base UI `GroupLabel` outside `Group`) and added Settings/Admin links to it. Font switched to Noto Sans Bengali site-wide. |
| 2026-11-07 | Print agent 1.0.0 finished: self-installing per-user exe with shortcuts and uninstall, auto-update via `/downloads/agent.json`, SumatraPDF downloaded on first start, embedded icon, production server `https://scan-and-print.vercel.app` built in, `agent/release.ps1`. Dashboard → ডিভাইস has an "এজেন্ট ডাউনলোড" button. Tested on the dev PC against a local server: install, pairing window, cash popup + approve, auto-update 1.0.0 → 1.0.1, uninstall. Not yet tested on a real printer. |
| 2026-11-07 | **Cash orders no longer need approval**: the customer enters name + mobile number (validated; Bangla digits and +88 accepted) and the job is queued immediately. Removed the approval cards, sidebar badge, agent popup and `/api/agent/approvals`; old `awaiting_approval` jobs can still be printed or cancelled from the order menu. Dashboard shows the customer on cash orders, chimes with who owes how much, and the overview shows today's cash to collect. The pairing dialog now shows the PC connecting live (waiting → connected → printers found). Agent: status window instead of the popup, redesigned pairing window, SumatraPDF download retried every minute. |
| 2026-11-10 | Local MongoDB volume reset (old data was FCV 7.0, which mongo 8.2 cannot open). Agreed the next feature set (Phase 2.5): page selection with previews, duplex, paper sizes, multiple files per order, images; Word skipped. Settings page redesigned into sections with a side menu; cash orders ask for name and/or phone per the owner's switches. |
| 2026-11-10 | **Phase 2.5 done.** Orders can hold up to 20 files (PDF, JPG, PNG), each with its own pages (picked on page previews), color, both sides, paper size (A4/Legal/A3) and copies; one token and one payment. New `Order` model (payment, customer, token) with print jobs per file; public API moved to `/api/public/orders`. Settings → প্রিন্টের দাম has Legal/A3 switches and prices. Agent 1.1.0 prints page ranges, duplex and paper size and reports printers' paper sizes; such jobs never go to older agents. Tested end-to-end with the dev agent (two files in one order, pages 1,3-5 duplex Legal → duplex printer, photo → color printer, ৳42 total). |
| 2026-11-10 | Admin income fixed: "মাসিক আয় (সক্রিয়)" estimated devices × fee for every open shop (trials included). Now "মেয়াদ বাড়ান" also asks for the amount received (pre-filled from devices × fee × months), stored as a `SubscriptionPayment`, and "এই মাসের আয়" adds up only this month's real payments. Settings text trimmed to titles; price inputs larger with "টাকা". |
| 2026-11-10 | Customer print screen polished (filled selected options, prominent page-picker button, per-file price box, numbered steps, sticky total bar; separate PDF and photo pickers because Android's photo picker hid PDFs). QR page renamed "QR ও লিংক" with a share card: copy link, native Share, WhatsApp. |
| 2026-11-10 | Large uploads fixed for Vercel (4.5 MB request body limit): files over 3.5 MB are sent in pieces to `/api/public/uploads` and joined server-side, with per-piece retries; PDFs still stay in our own MongoDB. Tested with a 10 MB PDF (3 pieces). Order history: delete one finished order or all completed/cancelled orders. QR page: share/open link buttons in the header. Status page: per-stage animations and a step tracker. |
| 2026-11-10 | Rebranded to **মুদ্রণ (Mudron)**: logo mark from `agent/ui/logo.svg` in the site header/sidebar/login, page titles, footer, README; agent shows "Mudron" in Windows (shortcut, installed apps, tray, dialogs) and মুদ্রণ in its windows. Internal names (exe, install folder, registry, domain) unchanged so installed agents keep updating. |
| 2026-11-10 | Logo is now the printing-press illustration (`public/images/logo-small.svg`) in the navbar, sidebar and footers. Landing hero shows it animated (`components/printing-press.tsx`: gears and rollers turn, a printed sheet feeds out, lights blink; CSS only, off for reduced motion). |
| 2026-11-10 | Nav/site logo switched back to the main mark `agent/ui/logo.svg` (blue tile + sheet); the printing press stays as the animated hero. |
| 2026-11-10 | Site logo is now the full wordmark `public/images/logo.svg` (press + মুদ্রণ + tagline) everywhere `Logo` is used. |
| 2026-11-10 | Photo uploads failed on Vercel (PNG → PDF conversion in JS was too slow for the function). Photos are now re-saved in the browser as JPEG (92%, max 3508 px, white background, phone rotation applied; PNGs under 1 MB stay lossless), and the upload route has `maxDuration = 60`. A 62 MB PNG now uploads as a 1.7 MB file. |
| 2026-11-10 | Local MongoDB kept restarting (exit 62): the volume had been opened once with `mongo:8` (now 8.3), which raised its featureCompatibilityVersion to 8.3, so the pinned `mongo:8.2` refused to start. `docker-compose.yml` now pins `mongo:8.3`; data kept. |
| 2026-11-10 | **Both-sides pricing per sheet.** Duplex jobs are charged per sheet (30 pages = 15 sheets; 31 pages = 16), with a separate per-sheet price per paper size in Settings (defaults to the one-side price). Color printing is one side only by default; a switch in Settings turns on color both-sides with its own sheet price, and it also needs a printer that is both color and duplex. Tested via the API against the local DB (৳90 → ৳45, ৳2.5/sheet → ৳37.5, color 31 pages at ৳15/sheet → ৳240). |
| 2026-11-11 | **Fixed: both sides on Legal/A3 didn't work.** (1) Agent 1.1.0 sent `paper=legal`/`paper=A3` to SumatraPDF 3.6.1, which only matches a driver's paper whose name is exactly that ("Legal 8.5 x 14" doesn't match), so it silently kept another paper and duplex got lost. Agent 1.2.0 sends `paperkind=<DMPAPER id>`. (2) Printers reported one duplex flag for all sizes, and the customer page offered both sides and Legal/A3 separately, so a job could need a printer that doesn't exist. Agent 1.2.0 asks the driver per size (`DocumentProperties` validation) and reports `duplexSizes`; the server routes, prices and offers both sides per paper size (`printerDuplexes()` in `lib/constants.ts`). Legal/A3 both sides stay hidden until the shop's agent is 1.2.0. |
| 2026-11-11 | Admin shop table shows every column on phones (scrolls sideways). **Orders expire after 24 hours:** a file not printed within 24 h of being placed is cancelled and its PDF deleted, so a PC switched on days later doesn't print stale orders and storage isn't wasted; the customer's status page says why (and to ask the shop for a bKash refund). The "printer offline" notice on the order page now mentions the 24-hour limit. |
| 2026-11-11 | Planned Phase 2.6: owners pay the subscription online (manual bKash/Nagad with admin approval, bKash merchant, EPS), all configured from Admin → পেমেন্ট সেটআপ and sharing one pending → paid/failed/rejected flow. |
| 2026-11-11 | **Phase 2.6 built.** Owners pay the subscription from "বিল ও পেমেন্ট": manual bKash/Nagad Send Money (TrxID + sender, admin approves/rejects in Admin → পেমেন্ট), bKash merchant and EPS (redirect, then verified with the gateway's status API). All three are configured and switched on/off in Admin → পেমেন্ট সেটআপ, no code changes needed when the merchant accounts arrive. One flow: `SubscriptionPayment` pending → paid/failed/cancelled/rejected; only paid extends `paidUntil` (`markPaid()` in `lib/billing.ts`, idempotent) and counts as income. Main on/off switches are now a larger green "চালু / বন্ধ" switch at the right of each section title (`components/master-switch.tsx`), also on the shop's cash and bKash settings. |
| 2026-11-11 | **Subscription discounts:** Admin → দোকান → menu → ছাড় gives a shop a % off or a fixed monthly fee, with an optional end date and a note. `monthlyFee()` in `lib/billing.ts` applies it everywhere (billing page with the full price struck through, gateway and manual payments, the admin's suggested amount, overview). The admin shop table has a মাসিক ফি column. **Settings redesigned** to match the admin pages: header + underlined tabs (`components/page-tabs.tsx`, shared with admin), full cards and wider layouts (profile in two columns, A4/Legal/A3 prices side by side, cash and bKash side by side) instead of a narrow column with empty space. |
| 2026-11-12 | **Renamed everything to Mudron; production moves to `https://mudron.org`** (self-hosted VPS, Caddy, MongoDB shared with another app in its own container). Agent 1.3.0 is `Mudron.exe` (CLI `mudron`), installs to `%LOCALAPPDATA%\Programs\Mudron`, data in `%APPDATA%\Mudron`, registry/mutex names `Mudron`, env vars `MUDRON_SERVER` / `MUDRON_SUMATRA`. Installing it over a ≤ 1.2.0 "ScanAndPrint" agent stops the old one, takes over its pairing (server switched to mudron.org) and removes the old files and registry entries. npm package, compose project and local DB name are `mudron`. **Deployed to mudron.org:** Docker image (`Dockerfile`, standalone output), shared `/var/www/infra` stack (Caddy + MongoDB 8 with a user per app) also serving eshopbd.site, Atlas data copied into the `mudron` database, agency-os demo removed. See `deploy/README.md`. |
| 2026-11-12 | **SEO and AI discoverability:** `robots.txt` (`app/robots.ts`: public pages open to search and AI crawlers such as GPTBot, ClaudeBot, PerplexityBot, Google-Extended; dashboard, login, onboarding, API and order pages closed), `sitemap.xml` (home, llms.txt and every active shop page, read per request), `llms.txt` (plain English + Bangla description, how it works, pricing, FAQ), `manifest.webmanifest`, a 1200×630 link-preview image (`app/opengraph-image.tsx`), site-wide title/description/keywords/Open Graph/Twitter tags (`lib/seo.ts`), canonical URLs per page, schema.org JSON-LD on the home page (Organization, WebSite, SoftwareApplication with price, FAQPage), shop pages with their own description and preview, noindex on signed-in pages. `APP_URL`, `DEVICE_MONTHLY_FEE` and `TRIAL_DAYS` are now Docker build args too, since prerendered pages bake them in. |
| 2026-11-12 | Google Tag Manager on every page via `@next/third-parties` in `app/layout.tsx`, production builds only. The container ID comes from `GOOGLE_ANALYTICS_ID` (`GTM-KSQJDV95`), baked in at build time (Docker build arg); the production compose file moved to `docker-compose.prod.yml` in the repo root so Compose reads `.env` for it. |
| 2026-11-12 | Public **install guide** `/guide` (6 steps with the দোকান ড্যাশবোর্ড → ডিভাইস → এজেন্ট ডাউনলোড screenshot `public/images/guide/download-agent.png`, tray icon colors, troubleshooting, update/uninstall), **support** `/support`, **terms** `/terms` and **privacy** `/privacy` pages. WhatsApp support number +880 1521-505130 (`SUPPORT_WHATSAPP` in `lib/constants.ts`) on these pages and in the footer. Site header/footer shared (`components/site-header.tsx`, `site-footer.tsx`, `content-page.tsx`); nav gains "ইনস্টল গাইড" and collapses to the menu below `lg`. New pages in sitemap and llms.txt. |
| 2026-11-12 | Subscription plan discounts: 3 months 5%, 6 months 10%, 12 months 15% off (`BILLING_MONTH_DISCOUNTS` / `billingAmount()` in `lib/constants.ts`, applied on top of the shop's `monthlyFee(shop)` in the pay form and in both billing actions). WhatsApp number shown in English digits. |
| 2026-11-12 | **Devices chosen at payment + grace period.** The pay form has a device stepper (1–20); the count can only change from 5 days before the end date (otherwise owners contact us on WhatsApp and the admin raises the limit), not with a fixed-fee discount. The payment stores `devices`; when paid the shop's limit becomes that and extra enabled printers are switched off. Dashboard-wide banner: orange "N days left" in the last 5 days, red "N days left, then printing stops" during 5 free grace days after the end date, red "printing stopped" after. Orders are accepted until end date + 5 days. Admin payment list shows the device count. |
| 2026-11-12 | **Billing hardening (production).** `extendShop` is one atomic update (two payments settled at once both count; before, one could be lost). `markPaid` extends and sets the device limit in that same update, and puts the payment back to pending if that fails. The bKash subscription callback no longer marks a payment "failed" when bKash took the money but our database write failed (it stays pending for the admin). Owner payments send the amount shown and are refused if the server price differs. A payment carries a device count only when chosen in the renewal window. Extra printers are switched off keeping connected and oldest first, and their queued jobs are re-routed. Dev: models rebuild on hot reload (a stale model silently dropped the new `devices` field). Outside the renewal window the pay form shows a countdown ("ফ্রি ট্রায়ালের / মেয়াদ শেষ হতে আর N দিন বাকি"). Verified with 48 scripted checks against MongoDB and an end-to-end manual bKash payment in the browser (submit → approve → limit 2→1, one printer off, extended from the old end date). |
| 2026-11-12 | Onboarding asks how many printers/copiers the shop will connect (stepper 1–20, pre-set from `TRIAL_DEVICE_LIMIT`) and shows live plan prices for that count: 1 month, 3/6/12 months with 5/10/15% off (`components/plan-pricing.tsx`), plus "first N days free". The trial starts with that device limit. Tested in the browser: 3 devices → ৳900/month, 12 months ৳9,180, shop created with limit 3. |
| 2026-11-12 | Admin can **delete a shop permanently** (shop menu → দোকান মুছে ফেলুন, besides the reversible "দোকান বন্ধ করুন"). Red warning listing what is lost; the button stays disabled until the admin types the shop's link, also checked on the server (`deleteShop` in `app/dashboard/admin/actions.ts`). Deletes stored PDFs, print jobs, orders, upload pieces, printers, computers and subscription payments, then the shop last (a half-finished delete can be re-run); the owner's login stays. Tested in the browser: everything for the shop gone, including the GridFS file; other shops untouched. |
| 2026-11-12 | **Codebase restructured, no feature changes:** every page's code moved to `features/<feature>/` (page entry, view components, `hooks/` for client logic, `actions.ts`, `queries.ts`); `app/` keeps only thin route files (see `features/README.md`). `app/dashboard/actions.ts` split per feature. **Search + pagination (20 rows) on every dashboard table:** admin shops (name, phone, link, owner email), admin pending + history payments, print orders (token incl. Bangla digits, name, phone), billing history (TrxID, sender). **Smoother feel:** top progress bar on every link navigation; `useAction` keeps buttons pending until the next page is shown; onboarding shows "তৈরি হচ্ছে… / ড্যাশবোর্ড খোলা হচ্ছে…" and prefetches the dashboard. The 8–10 s after onboarding was the dev server compiling `/dashboard` the first time; the production build renders it in 0.2–0.6 s. Verified: tsc, lint, build, every page signed in (owner + admin) against a seeded local DB, search/paging in the browser. |
| 2026-11-12 | **Smoother login/onboarding.** Signed-in users are sent straight to their home (`homePathFor()` in `lib/auth.ts`: admin panel, dashboard, or onboarding when there is no shop) from the Google callback, the login page and the home-page button, instead of via `/dashboard`, whose streamed redirect to onboarding only fired after a click. The onboarding form is now part of the prerendered page (it only needs build-time values; `TRIAL_DEVICE_LIMIT` became a Docker build arg), so it shows at once; a hidden check sends owners who already have a shop to the dashboard. Removed the plan table from onboarding; the device stepper shows the monthly total. Fixed: a stale dashboard prefetch flashing onboarding after setup, the "লগআউট হচ্ছে…" toast staying after logout, and loading skeletons flashing for 0.3 s on fast page switches (they now fade in only after 0.4 s). Sidebar is white in light mode. |
| 2026-11-12 | Login always lands somewhere usable: anyone without a shop goes to onboarding first, **admins included** (an admin with no shop used to land on the admin panel, where every shop page bounced to onboarding on the first click); admins get an "এখন না, অ্যাডমিন প্যানেলে যান" link there. Logout no longer shows "লগআউট করা যায়নি" after logging out: the action only ends the session and the browser opens /login itself (a `redirect()` inside the action reached the client as an error). |
| 2026-11-17 | **Both sides printed one-sided on a real duplex printer** (4-page PDF → 4 sheets). Server, API and agent all passed `duplex` correctly; SumatraPDF only sets the standard `dmDuplex` field of the DEVMODE, which many drivers ignore in favour of the setting in their private data. Agent 1.3.1 (`agent/src/job_defaults.rs`): before a both-sides job it lets the driver build the settings from a PrintTicket (`JobDuplexAllDocumentsContiguously = TwoSidedLongEdge`, as the Windows print dialog does), makes them the printer's per-user default while SumatraPDF prints, then restores the old default; a backup in `%APPDATA%\Mudron\printer-default.bin` is restored on the next start if the agent dies mid-print. The log shows the option the driver chose ("driver settings for both sides: …"). Tested the PrintTicket/SetPrinter path on the dev PC (Print to PDF, no duplex); not yet on a duplex printer. **Agent icon is now the official logo:** `build.rs` renders `public/images/logo-small.svg` (resvg) into the exe .ico, shortcuts and tray icon (status dot kept); the popups show it too, `agent/ui/logo.svg` removed. |
| 2026-12-21 | **Deploy button.** GitHub → Actions → Deploy → Run workflow (`.github/workflows/deploy.yml`, manual only, nothing runs on push) connects to the VPS and runs `deploy/deploy.sh`: pull `main`, build, restart, wait until healthy, prune. Its SSH key can only run that script. Rehearsed in a container; needs the one-time setup in `deploy/README.md` before first use. |
| 2026-12-21 | **Referral bonus** (Phase 2.8). Taka instead of points, so owners see directly what comes off the bill. The balance is worked out from the bonus records and payments, never stored, so a rejected payment returns its bonus; the reward needs a real payment, so fake shops cost more than they earn. Tested in the browser against a local database (21 checks: invite → onboarding → payment → approval → bonus → next bill, reject, hand-recorded payment, switched off). Not tested with bKash/EPS. **Agent: "VCRUNTIME140_1.dll was not found" on some PCs.** The exe needed the Visual C++ runtime, which only PCs with certain other software have; it is now linked in, and `release.ps1` refuses an exe without it. Not released yet: the dev PC lacks the C++ Build Tools. |
| 2026-12-22 | **Support WhatsApp numbers in Admin → সাধারণ** (`/dashboard/admin/general`). The admin adds, removes and labels up to 5 numbers; the first is the main one (footer, help boxes, bill page), `/support` and llms.txt list them all. A start message is typed into the chat (default "আসসালামু আলাইকুম, মুদ্রণ সাপোর্ট দরকার।") so support chats stand out. Stored in the new `SiteSettings` document; read with `getSupportContacts()` (`lib/support.ts`, `"use cache"` + tag, expired by `updateTag` on save) behind `<WithSupportContacts>`, because the build has no database: the number streams into the otherwise static public pages. `SUPPORT_WHATSAPP` is gone. **Admin payments split into two tabs**: যাচাইয়ের অপেক্ষায় (`/dashboard/admin/payments`) and সাম্প্রতিক পেমেন্ট (`/history`), where each payment can be deleted after a confirmation. Deleting removes only the record: the shop's end date stays, the payment leaves the income total and bonus it used returns to the shop. Checked with tsc, eslint, next build and the actions against a local database (not clicked through in a browser). |
| 2026-12-22 | **Dashboard announcement** (Admin → সাধারণ → ঘোষণা). The admin writes a banner for every shop owner: colour (তথ্য / সুখবর / সতর্কতা / জরুরি), optional title, message, optional button (a dashboard path or https:// link) and optional end date, with a live preview. It shows above the subscription banner; an owner can close it, which hides it in that browser for the rest of the day (Dhaka) and it comes back the next day. Changing the text or switching it on again gives it a new `version`, so it shows again at once even to owners who closed it today. Stored in `SiteSettings.announcement`, read with `getAnnouncement()` (`lib/announcement.ts`, cached, tag `ANNOUNCEMENT_TAG`); the close is kept in localStorage (`use-announcement-visibility.ts`). Checked with tsc, eslint, next build and the save action against a local database; the close/next-day behaviour was not clicked through in a browser. |
| 2026-12-22 | **Security and reliability pass** (maturity 6.5 → 8.3; see "🎯 Maturity"). *Attacks closed:* per-IP rate limits on every public endpoint, pairing and Google sign-in (`lib/rate-limit.ts`, generous for shops whose customers share one IP); uploads need a `Content-Length` within bounds before they are read (no more unbounded or chunked bodies), bytes per IP are counted and a shop's drafts are capped at 1.5 GB; a 300 KB PDF that inflated to 300 MB, a 61 KB PNG that took 550 MB and a PNG with a bad chunk length that **froze the whole server** are refused (`lib/file-limits.ts`); checkout and the bKash callback lock the order, so a customer can no longer pay for a cheap version of an order while a dearer one gets placed, and paying again settles an earlier bKash payment instead of charging twice; gateway amounts must be present and at least the price; an EPS callback only fails a payment on a final failure status; security headers (CSP frame-ancestors/object-src/base-uri/form-action, HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP; no X-Powered-By); mongoose 9.13 and other dependency fixes (`npm audit`: 0). **Sign out of all devices** in the account menu (`sessionVersion` on the user). *Smoother printing:* a job stuck in "printing" (PC switched off mid-print) fails after an hour so the owner can reprint it, a late "completed" report still counts, removing a PC fails its printing jobs, failed files expire after 24 h (privacy), orphaned files are swept after 3 h, queue upkeep runs at most every 15 s per shop instead of on every poll, and deleting a shop removes its transfers. Install guide explains the VCRUNTIME140_1.dll error. *Landing hero:* the press now runs real print cycles: rollers spin up, the last print drops away, a sheet feeds out as fast as the rollers turn, they slow to a stop, the sheet settles and the "done" light comes on. *Tests and operations:* `npm test` (44 unit tests), `npm run test:e2e` (41 end-to-end checks against a local database, including the attacks above), CI on every push, `/api/health` for Docker, the deploy and an uptime alert, nightly backups (`deploy/backup.sh`) and capped container logs. Verified with tsc, eslint, both test suites, `next build`, and every public and dashboard page at phone width in headless Edge. Agent 1.4.0 is still unreleased (no Rust on this PC). |
| 2026-12-22 | **Error log, end-to-end CI, deploy rollback** (maturity 8.3 → 8.7). Unexpected server errors (pages, API routes, actions) are kept in MongoDB through `instrumentation.ts` → `lib/server-errors.ts`: one entry per error and place with a count, no query strings, bodies or headers, gone 14 days after the last time; Admin → **এরর** lists them (search, pages, stack under "বিস্তারিত", delete) and its tab shows how many happened in the last 24 hours. CI gained an end-to-end job: build, run like the Docker image next to MongoDB 8.0, `npm run test:e2e`, whose new last check fails on any server error logged during the run (42 checks). `deploy.sh` keeps the running image as `mudron-app:previous` and starts it again when the new version isn't healthy, saving the failed one's log to `/root/mudron-failed-deploy.log` (tested with Docker Compose). `.gitattributes` keeps `*.sh` LF. A 189-request probe with malformed and hostile input found no app crash; a malformed `%`-encoding in a dynamic path gets Next.js's bare 500 instead of 400 (framework, harmless). Verified: tsc, eslint, 55 unit tests, `next build`, 42/42 e2e locally and in a CI-like run (standalone server, no `.env`, made-up secrets), the error page at phone and desktop width. |
| 2026-11-24 | **Shop tools restyled (Apple-style).** Tool dialogs are a bottom sheet on phones (grabber, round close button), choices are iOS segmented controls with a sliding thumb, grouped grey cards, large photo tiles (Take Photo / Photo Library), tinted secondary buttons. Wording made more natural: action buttons in English (Rotate, Done, Adjust, Remove, Retake, Add to Order, Download PDF), labels reworded ("ক্যামেরা স্ক্যান" → "ডকুমেন্ট স্ক্যান", ফিল্টার: সাদা-কালো / গ্রেস্কেল / রঙিন, জলছাপ, প্রিন্ট প্রিভিউ). The shop page `/s/[slug]` got the same treatment: large shop title, step bar, price chips, softer notices, segmented options and a copy stepper on each file, a page-picker sheet with round check marks, tinted Add PDF / Add Photo, and English payment buttons (Pay with bKash, Pay Cash at Counter, Place Order; also on `/j`). Rotate in the card and scan corner editors now turns the photo itself, corners included (`rotateSide()`), so the editor shows the way it will print; before, only the result turned. |
| 2026-11-23 | **Phase 2.7 verified and hardened.** Independent code review + tests: 46 scripted API checks, the real agent's scan and receive sessions (`mudron transfer scan|receive`, a new debug command) against a local server, the four tools and the dashboard pages in the browser. Fixed: a scan paused mid-write (slow copier over the network) was sent half-finished, so the agent now waits until the file is closed, unchanged for 2 s and ends like a complete PDF/JPEG/PNG; scanner software that reuses one file name had later scans ignored; files from customers now get the Windows "from the internet" mark (Office opens them in Protected View, macros blocked); counter orders failed in shops with cash off; 2/4 pages per sheet ignored a page's rotation and crop and garbled password-protected PDFs (now kept one per sheet); NID cards too big for A4 could be cut off (now blocked with a message) and portrait custom cards were squashed; a slow background change could overwrite a newer choice; multi-page PDFs could be priced as a photo sheet. |
| 2026-11-22 | **Customer self-service tools and counter mode (Phase 2.7).** Shop page tools: NID/ID card copy (both sides on one A4 at true size), camera scan, passport photo sheet (background removal in the browser with MediaPipe, self-hosted), online-form photo + signature resizer (free download). Print jobs get a `kind`; documents and scans can print 2 or 4 pages per sheet (laid out on the server at download). Shops can turn on photo sheets with their own price and mark a photo printer. Counter orders for the signed-in owner (cash, no customer details). Agent 1.4.0 counter window: scan to a customer's phone by QR and receive their files on the PC, through 30-minute `Transfer` sessions (`/t/[id]`). Word to PDF and all third-party channels left out by decision. |
| 2026-11-11 | Maturity review: **6.5/10** (code 8, features 8, security 7, performance 7, reliability/testing 4, operations 4). Goal 9+; the steps to get there are listed under "🎯 Maturity" in section 4. |
