# BriefReady

**Don't guess the brief. Clarify it.**

BriefReady is a zero-backend React + Vite web app that helps freelancers turn vague client messages (English, Hindi, or Hinglish) into verified, quote-locked project briefs and deliverables checklists.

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
