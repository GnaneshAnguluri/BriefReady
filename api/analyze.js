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
  },
  "customQuestions": [
    {
      "label": { "en": "Short topic", "hi": "छोटा विषय", "hing": "Short topic" },
      "question": {
        "en": "Specific clarifying question tailored to this project?",
        "hi": "इस प्रोजेक्ट के बारे में स्पष्ट सवाल हिंदी में?",
        "hing": "Is project ke baare mein specific question Hinglish mein?"
      },
      "options": [
        { "en": "Option A", "hi": "विकल्प A", "hing": "Option A" },
        { "en": "Option B", "hi": "विकल्प B", "hing": "Option B" },
        { "en": "Option C", "hi": "विकल्प C", "hing": "Option C" }
      ]
    }
  ]
}
Include 1 to 2 short, practical customQuestions tailored to the client's specific domain/features (e.g. for a bakery: delivery radius or custom cake orders), avoiding anything already confirmed. Keep all en, hi, and hing strings concise. Keep each hi string strictly in pure Devanagari script (no half-Latin mixed words), and keep en/hing strictly in Latin script.`;

const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-4-hydrogen',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-flash-latest',
];

async function discoverFlashModel(apiKey, tried = []) {
  const listRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=${encodeURIComponent(
      apiKey.trim()
    )}`
  );
  if (!listRes.ok) return null;
  const listData = await listRes.json();
  const candidates = (listData?.models || []).filter(
    (m) =>
      Array.isArray(m.supportedGenerationMethods) &&
      m.supportedGenerationMethods.includes('generateContent') &&
      !/tts|audio|image|embedding|robotics|computer-use|live/i.test(m.name) &&
      !tried.includes(m.name.replace(/^models\//, ''))
  );
  const preferred =
    candidates.find((m) => /gemini-4/i.test(m.name)) ||
    candidates.find((m) => /gemini-3\..*flash/i.test(m.name)) ||
    candidates.find((m) => /gemini.*flash/i.test(m.name)) ||
    candidates.find((m) => /gemini/i.test(m.name)) ||
    candidates[0];
  return preferred ? preferred.name.replace(/^models\//, '') : null;
}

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

    const callModel = async (model, thinkingBudget = model === 'gemini-4-hydrogen' ? 256 : /lite|flash-latest/i.test(model) ? null : 0) => {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`;
      const generationConfig = {
        temperature: 0.1,
        responseMimeType: 'application/json',
      };
      if (thinkingBudget !== null) {
        generationConfig.thinkingConfig = { thinkingBudget };
      }
      const perCallController = new AbortController();
      const timeoutMs = model === 'gemini-3.5-flash-lite' ? 5500 : 4500;
      const timer = setTimeout(() => perCallController.abort(), timeoutMs);
      try {
        return await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: perCallController.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ role: 'user', parts: [{ text: text.slice(0, 6000) }] }],
            generationConfig,
          }),
        });
      } finally {
        clearTimeout(timer);
      }
    };

    const modelsToTry = [...GEMINI_MODELS];
    let triedDiscovery = false;

    for (let i = 0; i < modelsToTry.length; i++) {
      const model = modelsToTry[i];
      let response;
      try {
        response = await callModel(model);
        if (response.status === 400 && !/lite|flash-latest/i.test(model)) {
          response = await callModel(model, null);
        }
      } catch (fetchErr) {
        lastStatus = 504;
        lastMsg = `${model} timed out or aborted; trying fallback.`;
        continue;
      }

      if (response.ok) {
        const data = await response.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const rawText = parts
          .filter((p) => p && !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        if (!rawText) {
          lastStatus = 502;
          lastMsg = `Empty response from ${model}.`;
          continue;
        }
        try {
          const parsed = JSON.parse(rawText);
          parsed.modelUsed = model;
          return res.status(200).json(parsed);
        } catch {
          lastStatus = 502;
          lastMsg = `Invalid JSON returned by ${model}.`;
          continue;
        }
      }

      lastStatus = response.status;
      const errBody = await response.text();
      try {
        lastMsg = JSON.parse(errBody)?.error?.message || lastMsg;
      } catch {
        lastMsg = errBody.slice(0, 200) || lastMsg;
      }

      if (response.status !== 404 && response.status !== 503 && response.status !== 429) break;

      if (i === modelsToTry.length - 1 && !triedDiscovery) {
        triedDiscovery = true;
        const discovered = await discoverFlashModel(apiKey, modelsToTry);
        if (discovered && !modelsToTry.includes(discovered)) {
          modelsToTry.push(discovered);
        }
      }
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
