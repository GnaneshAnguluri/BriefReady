# BriefReady

**Don't guess the brief. Clarify it.**

BriefReady is a React + Vite web app (with `/api/analyze`, `/api/reply`, and `/api/auth` Vercel serverless functions) that helps freelancers turn vague client messages (English, Hindi, or Hinglish) into verified, quote-locked project briefs and deliverables checklists.

## What the judge sees (central workflow)
1. **Paste** a vague request (or click an example) and press **Create fresh brief**.
2. The brief splits into **Confirmed requirements** (each with the client's exact words as evidence), **Unclear wording** (with why it is unclear) and **Missing decisions** (never filled with a guess).
3. The **original request is quoted** word for word, with confirmed and unclear words highlighted.
4. A **Deliverables checklist** and **Questions for the client** (with answer options, rewordable) are generated.
5. Everything is **editable**. Any edit not backed by the client's words is labelled *Your assumption, not confirmed*.
6. **Copy brief** copies everything (original request, sections, checklist, questions). **Download .md** saves it.

## What makes it a working product
- **Live analysis**: Fast Rules updates as you type. Smart AI waits for Create fresh brief. Changing the source hides the old result and generating a new brief resets edits and replies. Copy your edited brief first.
- **Robust detection**: dates (20 Dec, 20th December, 20/12), durations (within 2 hours, 2-3 weeks, ek hafte mein, kal tak, before Diwali), budgets with typos and Indian units (10rupess, 15k, 1.5 lakh, 10 hazar), Hinglish phrasing.
- **Project types**: Website, Mobile App, Logo & Branding, Social Media, Video, Content Writing (earliest mention wins).
- **Risk checks**: flags unrealistic inputs scaled by project type and feature complexity (e.g., an Android app in 3 days, an e-commerce website for ₹4,000, or "like Amazon") so they are confirmed before agreeing.
- **Hybrid Smart AI + Automatic Fast Rules Fallback**: Defaults to Smart AI (`gemini-3.5-flash-lite` for fast ~2s extraction, with automatic `gemini-3.5-flash` / `gemini-4-hydrogen` fallback via `/api/analyze`) with strict code-side `quoteExists()` verification (No-Invention guardrail). If Smart AI fails, has no API key, or takes longer than 10.5s, the app automatically switches to local Fast Rules mode, displays a clear notice explaining why, and offers a one-click `Retry Smart AI` button.
- **Multi-Brief Local History**: Save, switch between, and delete multiple client drafts in `localStorage` without losing edits.
- **Full Trilingual Client Form (English, Hindi, Hinglish)**: Carries fixed questions, dynamic follow-ups, AND trilingual AI-tailored questions into the shareable `#form=` link with full Hindi (`हिंदी`) and Hinglish UI labels, placeholders, badges, and language switching.
- **Automatic Client Replies (Zero Pasting Needed)**: When a client submits the form, answers are pushed directly back to the freelancer's open brief via `BroadcastChannel` + `localStorage` (same-browser instant sync) and `/api/reply` (supports Vercel KV / Upstash Redis with in-memory fallback), while keeping WhatsApp, SMS, and manual paste ready as backups.
- **Freelancer Sign In / Sign Up + Guest Access**: Dedicated Sign In / Sign Up page backed by `/api/auth` (salted `scrypt` hashing + HMAC session tokens, Upstash Redis / Vercel KV support, and local offline fallback) plus account-scoped saved briefs and 1-click **Continue as Guest**. Shared client links (`#form=...`) stay frictionless with zero login required.
- **Tested**: `npm test` runs 41 unit and corpus suites, including 41 realistic client messages, AI guardrail checks, context-aware risks, quote-lock formatting, trilingual AI questions, auto-reply relay tests, slow-AI fallback verification, Sign In / Sign Up auth tests, approval link round-trip, PDF 1.4 generation, and `/api/briefs` cloud sync tests.

## External Services & AI Disclosure
- **Smart AI Mode**: When Smart AI runs, the pasted client message is sent to `/api/analyze` (Google Gemini `gemini-3.5-flash-lite` with automatic Flash/Hydrogen fallback) strictly to extract structured brief JSON. BriefReady does not store brief messages on the AI endpoint, and every AI-extracted `Confirmed` requirement is verified verbatim against the original text in code.
- **Auto-Reply Relay (`/api/reply`)**: Relays form answers from client `#form=...` links back to the freelancer's browser using an anonymous random `rid` channel ID. Uses `KV_REST_API_URL`/`KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` (7-day TTL) when configured on Vercel, with an in-memory fallback for local `npm run dev` and warm serverless instances.
- **Fast Rules Mode**: Runs 100% locally in the browser with zero external requests.

## Key Features
- **No-Invention Detection & Proof Trail**: Every `Confirmed` item requires an exact quote verified in the original client message. Clicking any brief item highlights its source quote in the original message.
- **Weighted Clarity Score & Traffic Light**: Calculates the weighted share of confirmed key decisions (`<40%` Red, `40-74%` Yellow, `75%+` Green).
- **Editable Brief with Quote-Lock**: Editing a brief item with unsupported words automatically flags it as an `Assumption` so guesses never look like client-approved facts. Includes *"Ye client ne bola tha"* to manually verify a quote from the original text.
- **Trilingual Client Clarification Link (`#form=...`)**: Generates a compact hash-based URL (no server needed) for only the missing/unclear items in **English**, **Hindi (Devanagari)**, or **Hinglish**, with dynamic follow-up questions and optional Web Speech API voice input.
- **WhatsApp & SMS Share + Reply Merge**: Clients send a prefilled WhatsApp/SMS reply containing a `[BR:...]` code line. Freelancers paste it back to auto-update the brief, score, and deliverables checklist.
- **1-Click Copy Brief**: Copies a clean plain-text brief and deliverables checklist.

## Run Locally
```bash
npm install
npm run dev
```

## Run Tests & Build
```bash
npm test
npm run build
```
