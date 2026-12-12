# BriefReady

**Don't guess the brief. Clarify it.**

BriefReady is a React + Vite web app (with an optional `/api/analyze` Vercel serverless function) that helps freelancers turn vague client messages (English, Hindi, or Hinglish) into verified, quote-locked project briefs and deliverables checklists.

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
- **Hybrid Smart AI + Fast Rules**: Uses Google Gemini (`gemini-4-hydrogen` with automatic `gemini-3.5-flash` / `gemini-3.5-flash-lite` fallback via `/api/analyze`) for natural-language extraction with strict code-side `quoteExists()` verification (No-Invention guardrail), and falls back automatically to local regex/phrase rules when offline or without an API key.
- **Multi-Brief Local History**: Save, switch between, and delete multiple client drafts in `localStorage` without losing edits.
- **AI-Tailored Client Form**: Carries project-specific AI questions alongside fixed trilingual MCQs into the shareable `#form=` link and merges answers back into deliverables.
- **Tested**: `npm test` runs 33 unit and corpus suites, including 41 realistic client messages, AI guardrail checks, context-aware risks, quote-lock formatting, custom link prompts, and natural reply extraction.

## External Services & AI Disclosure
- **Smart AI Mode**: When `✨ Smart AI` is selected, the pasted client message is sent to `/api/analyze` (Google Gemini `gemini-4-hydrogen` with automatic Flash fallback) strictly to extract structured brief JSON. BriefReady does not store messages on any server, and every AI-extracted `Confirmed` requirement is verified verbatim against the original text in code.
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
