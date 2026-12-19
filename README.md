# BriefReady

**Don't guess the brief. Clarify it.**

BriefReady is a React + Vite web app (with `/api/analyze`, `/api/reply`, `/api/auth`, and `/api/briefs` Vercel serverless functions) that helps freelancers turn vague client messages (English, Hindi, or Hinglish) into verified, quote-locked, client-approved project briefs and downloadable PDFs.

- **Live Demo:** https://brief-ready-gnan.vercel.app/
- **GitHub Repo:** https://github.com/GnaneshAnguluri/BriefReady

---

## Quick Setup for Judges (Local Machine)

### Prerequisites
- **Node.js** `18+` (recommended `20+` or `22+`) and **npm**
- **Git**

### 1. Clone, install, and start
```bash
git clone https://github.com/GnaneshAnguluri/BriefReady.git
cd BriefReady
npm install
npm run dev
```
Open the URL printed in your terminal (typically **http://localhost:5173**).

### 2. Run automated tests & production build
```bash
npm test          # Runs all 41 automated unit, corpus, API & PDF test suites
npm run build     # Builds production bundle into dist/
npm run preview   # Serves the production build locally
```

### What works locally with ZERO setup (no API key or database required)
`vite.config.js` automatically loads `.env.local` (if present) and mounts all four API routes (`/api/analyze`, `/api/auth`, `/api/briefs`, and `/api/reply`) during `npm run dev` — **no Vercel CLI required**:
- **Sign In / Sign Up** + ephemeral **Continue as Guest** (reopening the app always shows Login after Guest).
- **Client Sidebar** (auto-opens on desktop, search, `+ New client brief`, inline `✎` rename, `🗑` delete/clear).
- **Fast Rules Engine** (100% offline extraction, quote highlighting, risk flags, clarity score).
- **Manual Brief Controls** (`+ Add confirmed item` with Quote-Lock, `Add as Assumption`, `+ Add unclear item`, *"The client did say this →"*).
- **Trilingual Client Form (`#form=...`)** in English, Hindi (`हिंदी`), and Hinglish, with dynamic follow-up questions and zero login required for clients.
- **Automatic Client Replies** (same-browser `BroadcastChannel` + `localStorage` + local `/api/reply` middleware).
- **Clickable Extra Requests** (`Approve`, `Reject`, `↺ Reset` right inside the Deliverables checklist).
- **Client Approval (`#approve=...`), Dated Scope Lock, Final Approval List, `Change after approval` log**, and **PDF / Markdown export** (`Download PDF`, `Download .md`, `Copy brief`, `Copy client scope`).

### Optional: Enable Smart AI (Gemini) locally
Choose either option — you do **not** need Vercel CLI:

**Option A — `.env.local` (recommended for testing `/api/analyze`):**
```bash
# macOS / Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```
Open `.env.local`, paste your key into `GEMINI_API_KEY=your_key` (get a free key from Google AI Studio), and restart `npm run dev`. `.env.local` is gitignored so it will never be committed.

**Option B — In-app BYOK key:**
Click **`⚙️ AI Key`** inside the **Client request** card and paste a Gemini API key (stored only in your browser's `localStorage`).

> **Note:** Without a Gemini key, Smart AI automatically falls back to offline **Fast Rules** mode and shows a clear notice explaining why.

### Optional: Verify the setup in one glance
1. Open **http://localhost:5173** → you should see the clean **Sign In / Sign Up** page.
2. Click **Continue as Guest** → workspace opens with the **Client Sidebar** expanded.
3. Click **Bakery order** → Smart AI runs if `GEMINI_API_KEY` is configured, or auto-switches to **Fast Rules** cleanly if not.

---

## Deploying to Vercel (Optional Environment Variables)

| Variable | Required? | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | For server-side Smart AI | Enables `/api/analyze` (`gemini-3.5-flash-lite` primary with Flash/Hydrogen fallback). Without it, the app auto-switches to Fast Rules. |
| `UPSTASH_REDIS_REST_URL` | Optional (recommended) | Connects Upstash Redis / Vercel KV for cross-device accounts (`/api/auth`), saved briefs (`/api/briefs`), and phone-to-laptop auto-replies (`/api/reply`). |
| `UPSTASH_REDIS_REST_TOKEN` | Optional (recommended) | Auth token for Upstash Redis / Vercel KV. *(Legacy `KV_REST_API_URL` / `KV_REST_API_TOKEN` are also supported.)* |
| `AUTH_SECRET` | Optional | Secret used to sign HMAC-SHA256 session tokens in `/api/auth` (falls back to `GEMINI_API_KEY` or an ephemeral runtime secret if unset). |

---

## 90-Second Judge Walkthrough
1. Open the app and click **Continue as Guest** (or create a freelancer account on **Sign Up**).
2. Load a sample (e.g. **Bakery order**) or paste your own message (try English, Hindi, or Hinglish).
3. Inspect **Confirmed**, **Unclear**, and **Missing** items; click any highlight in **Original request** to jump to its item. Try editing a confirmed value with unquoted words to see **Quote-Lock** flag it as an *Assumption* (without raising the Clarity Score).
4. Under **Ask & Reply → Form language & preview**, choose **Hindi** or **Hinglish** and click **Preview form ↗** (zero login required for clients).
5. Answer the questions, type `pink bg` in **"Anything else?"**, and submit.
6. Return to the freelancer tab — the reply arrives automatically with no pasting needed, and `pink bg` appears in the Deliverables checklist with clickable **Approve / Reject / `↺`** buttons.
7. Click **Preview approval ↗**, approve/reject extras, click **Approve & Lock Final Brief**, and submit a post-approval request (e.g. `blog page too`).
8. Back on the freelancer tab, review the locked **Final Approval List**, the separate **Change after approval** section, and click **Download PDF**.

---

## Key Features
- **No-Invention Detection & Proof Trail:** Every `Confirmed` item requires an exact quote verified verbatim via `quoteExists()` in the client's original message.
- **Weighted Clarity Score & Traffic Light:** Weighted share of confirmed decisions (`<40%` Red, `40–74%` Yellow, `75%+` Green).
- **Hybrid Smart AI + Automatic Fast Rules Fallback:** Uses `gemini-3.5-flash-lite` (~2s typical latency) with Flash/Hydrogen fallbacks via `/api/analyze`; if Smart AI fails, has no API key, or exceeds `10.5s`, it automatically switches to local **Fast Rules** with a clear notice and a 1-click **Retry Smart AI** button.
- **Manual Brief Controls:** `+ Add confirmed item` (enforces Quote-Lock with a 1-click **Add as Assumption** fallback), `+ Add unclear item`, and *"The client did say this →"* manual quote verifier.
- **Full Trilingual Client Form (`#form=...`):** English, Hindi (`हिंदी`), and Hinglish UI labels, standard questions, dynamic follow-ups, voice input fallback, and trilingual AI-tailored questions (mapped back to canonical English inside `[BR:...]`).
- **Automatic Reply Sync:** `BroadcastChannel` + `localStorage` (instant same-browser sync) and `/api/reply` polling, with WhatsApp, SMS, and manual paste always ready as backups.
- **Client Approval, Dated Scope Lock & PDF 1.4 Export:** Shareable `#approve=...` sign-off screen, locked **Final Approval List** card, separate **Change after approval** tracking, and zero-dependency `src/engine/pdf.js` export.
- **Client Sidebar & Accounts:** Collapsible ChatGPT-style sidebar with search, `+ New client brief`, inline `✎` rename, `🗑` delete/clear, Sign In / Sign Up (`/api/auth`, salted `scrypt` + HMAC tokens), ephemeral Guest demo, and per-user brief sync (`/api/briefs`).

---

## Project Structure
```text
├── api/
│   ├── _redis.js        # Shared optional Upstash Redis / Vercel KV helper
│   ├── analyze.js       # /api/analyze — Gemini extraction with model fallback
│   ├── auth.js          # /api/auth — salted scrypt signup/signin/token verify
│   ├── briefs.js        # /api/briefs — per-account cloud brief sync
│   └── reply.js         # /api/reply — client form & approval relay
├── src/
│   ├── data/            # Slots, trilingual question bank, hints, vague words
│   ├── engine/          # analyze, aiAnalyze, auth, format, link, pdf, questions, reply, risks, score, text
│   ├── pages/           # AuthPage.jsx, Freelancer.jsx, ClientForm.jsx, ApprovalPage.jsx
│   ├── App.jsx          # Hash routing (#form=, #approve=, #signin/#signup) + auth gate
│   └── index.css        # Full responsive desktop & mobile styles
├── tests/
│   └── runTests.mjs     # 41 automated test suites (Node built-in assert runner)
└── vite.config.js       # Dev server + loads .env.local + mounts all 4 /api/* endpoints
```

---

## Product Roadmap

### Phase 1 — Near-Term Polish (1–2 Weeks)
- **Unicode PDF export:** Bundle a lightweight Devanagari-compatible font subset so Hindi brief entries render natively inside `project-brief.pdf`.
- **Full approval value localization:** Extend translation from field labels on `#approve=` to option values too for end-to-end Hindi/Hinglish sign-off sheets.
- **Automated browser E2E suite:** Add Playwright smoke tests covering Login, Client Sidebar, `#form=`, auto-reply sync, `#approve=`, and PDF downloads on every PR.

### Phase 2 — Next 30 Days (Freelancer Workflow Depth)
- **Change-order price & timeline impact:** Let freelancers attach an estimated extra cost/days when logging a **Change after approval** and send it back for 1-tap client sign-off.
- **Reusable project templates:** Save preferred question sets for repeat niches (e.g., Shopify stores, dental clinics, café sites, social media retainers).
- **Direct WhatsApp Business & email delivery:** Send clarification links, reminders, and approved PDF receipts directly from the workspace.

### Phase 3 — Long-Term Vision (Agency & SaaS Scale)
- **Team & agency workspaces:** Role-based access, shared client directories, and full audit history across account managers and designers.
- **Milestone & invoice handoff:** Turn an approved scope lock straight into milestone checklists, deposit payment links, and client-facing status portals.
- **AI accuracy benchmark & analytics:** Track clarity-score lift, average approval turnaround time, and common scope-creep triggers per project category.

---

## Troubleshooting
- **Port 5173 already in use:** Vite will automatically pick the next free port (check the terminal URL), or run `npm run dev -- --port 3000`.
- **Smart AI falls back to Fast Rules locally:** Create `.env.local` from `.env.example` and add `GEMINI_API_KEY=...`, then restart `npm run dev` (or paste your key inside **`⚙️ AI Key`**).
- **Cross-device replies/logins don't sync across browsers on Vercel:** Connect **Upstash Redis** in Vercel **Storage** so `/api/reply`, `/api/auth`, and `/api/briefs` move from `"memory"` mode to persistent Redis storage, then redeploy.

## External Services & Privacy Disclosure
- **Smart AI Mode:** Sends pasted request text to `/api/analyze` (Google Gemini) strictly for structured JSON extraction; BriefReady does not store brief messages on `/api/analyze`, and every AI `Confirmed` requirement is verified verbatim against the original message in code.
- **Fast Rules Mode:** Runs 100% locally in the browser with zero external requests.
- **Auto-Reply Relay (`/api/reply`):** Uses an anonymous random `rid` channel ID to deliver form and approval submissions back to the matching brief (7-day TTL when Redis is connected).
