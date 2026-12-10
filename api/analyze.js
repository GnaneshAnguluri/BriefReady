// Vercel Serverless Function: /api/analyze
// Keeps GEMINI_API_KEY safe on the server via Vercel Environment Variables.

const SYSTEM_PROMPT = `You are BriefReady's strict project brief extractor.
Analyze the client's message (English, Hindi, or Hinglish) and extract ONLY facts explicitly stated.

Project types:
- "website": website, web app, ecommerce, online store, landing page
- "app": mobile app, android, ios
- "logo": logo, branding, brand identity
- "general": anything else

Slots to extract:
- deadline: exact date, timeframe, or vague urgency ("29th dec", "2 weeks", "jaldi", "asap")
- pages: page count or specific pages ("5 pages", "Home, Shop, Contact", "few pages")
- features: specific capabilities ("sell products online", "online payments", "UPI", "login", "contact form")
- content: who provides photos/text/logo ("I will send photos", "cousin will send photos")
- budget: exact amount/range or vague budget ("Rs 20,000", "₹10k", "fifteen thousand", "sasta", "affordable")
- definition_of_done: completion criteria ("after client approves", "go live", "handover")
- design: visual style or reference ("https://...", "dark mode", "minimalist", "modern", "Amazon jaisa")
- domain: domain/hosting status ("I have a domain", "need domain")

STRICT RULES:
1. status must be "confirmed", "unclear", or "missing".
2. If vague (e.g., "jaldi", "asap", "modern", "simple", "sasta", "affordable", "kuch features"), status MUST be "unclear".
3. For every "confirmed" or "unclear" slot, "quote" MUST be an exact, verbatim substring copied from the user's message (preserving exact words).
4. Never guess or invent missing details. If not mentioned, status MUST be "missing", value "", quote null.

Return ONLY valid JSON matching:
{
  "projectType": "website | app | logo | general",
  "slots": {
    "deadline": { "status": "...", "value": "...", "quote": "..." },
    "pages": { "status": "...", "value": "...", "quote": "..." },
    "features": { "status": "...", "value": "...", "quote": "..." },
    "content": { "status": "...", "value": "...", "quote": "..." },
    "budget": { "status": "...", "value": "...", "quote": "..." },
    "definition_of_done": { "status": "...", "value": "...", "quote": "..." },
    "design": { "status": "...", "value": "...", "quote": "..." },
    "domain": { "status": "...", "value": "...", "quote": "..." }
  }
}`;

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
    });
  }

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) {
    return res.status(400).json({ error: 'Message text is required.' });
  }

  try {
    let lastStatus = 502;
    let lastMsg = 'Gemini API request failed.';

    for (const model of GEMINI_MODELS) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: text.slice(0, 6000) }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawJson) {
          return res.status(502).json({ error: 'Empty response from Gemini API.' });
        }
        const parsed = JSON.parse(rawJson);
        return res.status(200).json(parsed);
      }

      lastStatus = response.status;
      const errBody = await response.text();
      try {
        const parsedErr = JSON.parse(errBody);
        lastMsg = parsedErr?.error?.message || lastMsg;
      } catch {
        lastMsg = errBody.slice(0, 200) || lastMsg;
      }

      // Only retry with fallback model on 404 (model not found)
      if (response.status !== 404) break;
    }

    return res.status(502).json({
      error: `Gemini API error (${lastStatus}): ${lastMsg}`,
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || 'Unexpected error calling AI analyzer.',
    });
  }
}
