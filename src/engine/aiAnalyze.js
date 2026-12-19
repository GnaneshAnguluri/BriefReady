import { PROJECT_TYPES, SLOT_MAP } from '../data/slots.js';
import { cleanEmailText, quoteExists } from './text.js';
import { detectProjectType, refineBrief } from './analyze.js';

const CLIENT_SYSTEM_PROMPT = `You are BriefReady's strict project brief extractor.
Analyze the client's message (English, Hindi, or Hinglish) and extract ONLY facts explicitly stated.
Return JSON with:
{
  "projectType": "website | app | logo | general",
  "slots": {
    "deadline": { "status": "confirmed | unclear | missing", "value": "", "quote": null },
    "pages": { "status": "confirmed | unclear | missing", "value": "", "quote": null },
    "features": { "status": "confirmed | unclear | missing", "value": "", "quote": null },
    "content": { "status": "confirmed | unclear | missing", "value": "", "quote": null },
    "budget": { "status": "confirmed | unclear | missing", "value": "", "quote": null },
    "definition_of_done": { "status": "confirmed | unclear | missing", "value": "", "quote": null },
    "design": { "status": "confirmed | unclear | missing", "value": "", "quote": null },
    "domain": { "status": "confirmed | unclear | missing", "value": "", "quote": null }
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
Rules:
- Vague terms (jaldi, asap, modern, simple, sasta, affordable, kuch features) MUST be "unclear".
- Every "confirmed" or "unclear" quote MUST be an exact verbatim substring from the input message.
- Never guess or invent missing details.
- Include 1 to 2 short customQuestions tailored to the project's domain/features, skipping anything already confirmed, with concise en, hi (pure Devanagari, no mixed Latin words), and hing (Latin script) strings.`;

/**
 * Applies BriefReady's No-Invention Guardrail to raw AI JSON output.
 * Any "confirmed" slot whose quote does not exist verbatim in originalText is downgraded.
 */
export function verifyAndBuildAnalysis(originalText, aiData) {
  const original = String(originalText || '');
  const cleanedText = cleanEmailText(original);
  const detectedPt = detectProjectType(cleanedText, original);
  const ptKey = PROJECT_TYPES[aiData?.projectType] ? aiData.projectType : detectedPt.id;
  const projectType = {
    ...PROJECT_TYPES[ptKey],
    quote: detectedPt.id === ptKey ? detectedPt.quote : null,
  };
  const activeSlots = projectType.slotIds.map((id) => SLOT_MAP[id]).filter(Boolean);

  const items = [];
  const states = {};

  for (const slot of activeSlots) {
    const raw = aiData?.slots?.[slot.id] || {};
    const rawStatus = raw.status;
    const rawQuote = typeof raw.quote === 'string' ? raw.quote.trim() : '';
    const rawValue = typeof raw.value === 'string' ? raw.value.trim() : '';

    let status = 'missing';
    let quote = null;
    let value = '';
    let source = 'unresolved';

    if (rawStatus === 'confirmed') {
      if (rawQuote && quoteExists(original, rawQuote)) {
        status = 'confirmed';
        quote = rawQuote;
        value = rawValue || rawQuote;
        source = 'original';
      } else if (rawValue) {
        // AI failed to provide a verbatim quote -> No-Invention rule blocks confirmation
        status = 'unclear';
        quote = null;
        value = rawValue;
        source = 'original';
      }
    } else if (rawStatus === 'unclear') {
      status = 'unclear';
      quote = rawQuote && quoteExists(original, rawQuote) ? rawQuote : null;
      value = rawValue || quote || '';
      source = quote ? 'original' : 'unresolved';
    }

    const item = {
      id: slot.id,
      label: slot.label,
      weight: slot.weight,
      value,
      originalValue: value,
      status,
      bucket: status,
      originalStatus: status,
      source,
      quote,
      quotes: quote ? [quote] : [],
    };
    items.push(item);
    states[slot.id] = item;
  }

  const pickLocField = (val, fallback = '', maxLen = 180) => {
    if (typeof val === 'string') {
      const s = val.trim().slice(0, maxLen);
      return { str: s || fallback, map: null };
    }
    if (val && typeof val === 'object') {
      const en = (typeof val.en === 'string' ? val.en.trim() : fallback).slice(0, maxLen) || fallback;
      const hi = (typeof val.hi === 'string' ? val.hi.trim() : en).slice(0, maxLen) || en;
      const hing = (typeof val.hing === 'string' ? val.hing.trim() : en).slice(0, maxLen) || en;
      return { str: en, map: { en, hi, hing } };
    }
    return { str: fallback, map: null };
  };

  const customQuestions = Array.isArray(aiData?.customQuestions)
    ? aiData.customQuestions
        .map((q, idx) => {
          if (!q) return null;
          const qLoc = pickLocField(q.question, '', 180);
          if (!qLoc.str) return null;
          const lLoc = pickLocField(q.label, 'Project detail', 40);
          const normOpts = Array.isArray(q.options)
            ? q.options.map((o) => pickLocField(o, '', 50)).filter((o) => o.str).slice(0, 4)
            : [];
          const hasOptMap = normOpts.some((o) => o.map);
          return {
            id: `ai_q_${idx + 1}`,
            label: lLoc.str,
            labelMap: lLoc.map,
            priority: 'nice',
            isAI: true,
            text: qLoc.str,
            textMap: qLoc.map,
            defaultText: qLoc.str,
            options: normOpts.map((o) => o.str),
            optionsMap: hasOptMap
              ? normOpts.map((o) => o.map || { en: o.str, hi: o.str, hing: o.str })
              : null,
          };
        })
        .filter(Boolean)
    : [];

  return refineBrief({
    originalText: original,
    cleanedText,
    projectType,
    activeSlots,
    items,
    states,
    customQuestions,
    modelUsed: aiData?.modelUsed || 'gemini-4-hydrogen',
    mode: 'ai',
  });
}

/**
 * Calls either the Vercel /api/analyze proxy or Gemini directly if user supplied a local key.
 */
export async function analyzeWithAI(originalText, { apiKey = '', timeoutMs = 10500 } = {}) {
  const text = String(originalText || '').trim();
  if (!text) {
    throw new Error('Please paste a client message first.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let aiData;
    if (apiKey && apiKey.trim()) {
      const models = [
        'gemini-3.5-flash-lite',
        'gemini-3.5-flash',
        'gemini-4-hydrogen',
        'gemini-3.6-flash',
        'gemini-3.7-flash',
        'gemini-flash-latest',
      ];
      let lastStatus = 502;
      let lastMsg = 'Check your API key.';
      let triedDiscovery = false;

      const sendReq = async (model, thinkingBudget = model === 'gemini-4-hydrogen' ? 256 : /lite|flash-latest/i.test(model) ? null : 0) => {
        const generationConfig = {
          temperature: 0.1,
          responseMimeType: 'application/json',
        };
        if (thinkingBudget !== null) generationConfig.thinkingConfig = { thinkingBudget };
        const perCall = new AbortController();
        const perTimer = setTimeout(() => perCall.abort(), model === 'gemini-3.5-flash-lite' ? 5500 : 4500);
        const onOuterAbort = () => perCall.abort();
        controller.signal.addEventListener('abort', onOuterAbort, { once: true });
        try {
          return await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
              apiKey.trim()
            )}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: perCall.signal,
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: CLIENT_SYSTEM_PROMPT }] },
                contents: [{ role: 'user', parts: [{ text: text.slice(0, 6000) }] }],
                generationConfig,
              }),
            }
          );
        } finally {
          clearTimeout(perTimer);
          controller.signal.removeEventListener('abort', onOuterAbort);
        }
      };

      for (let i = 0; i < models.length; i++) {
        const model = models[i];
        let res;
        try {
          res = await sendReq(model);
          if (res.status === 400 && !/lite|flash-latest/i.test(model)) {
            res = await sendReq(model, null);
          }
        } catch {
          if (controller.signal.aborted) {
            throw new Error(`Smart AI was too slow (>${Math.round(timeoutMs / 1000)}s).`);
          }
          lastStatus = 504;
          lastMsg = `${model} timed out; trying fallback.`;
          continue;
        }
        if (res.ok) {
          const data = await res.json();
          const parts = data?.candidates?.[0]?.content?.parts || [];
          const rawJson = parts
            .filter((p) => p && !p.thought && typeof p.text === 'string')
            .map((p) => p.text)
            .join('')
            .trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '');
          if (!rawJson) {
            lastStatus = 502;
            lastMsg = `Empty response from ${model}.`;
            continue;
          }
          try {
            aiData = JSON.parse(rawJson);
            aiData.modelUsed = model;
            break;
          } catch {
            lastStatus = 502;
            lastMsg = `Invalid JSON returned by ${model}.`;
            continue;
          }
        }
        lastStatus = res.status;
        const errText = await res.text().catch(() => '');
        try {
          lastMsg = JSON.parse(errText)?.error?.message || lastMsg;
        } catch {
          if (errText) lastMsg = errText.slice(0, 160);
        }
        if (res.status !== 404 && res.status !== 503 && res.status !== 429) break;

        if (i === models.length - 1 && !triedDiscovery) {
          triedDiscovery = true;
          const listRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=${encodeURIComponent(
              apiKey.trim()
            )}`,
            { signal: controller.signal }
          ).catch(() => null);
          if (listRes?.ok) {
            const listData = await listRes.json();
            const candidates = (listData?.models || []).filter(
              (m) =>
                Array.isArray(m.supportedGenerationMethods) &&
                m.supportedGenerationMethods.includes('generateContent') &&
                !/tts|audio|image|embedding|robotics|computer-use|live/i.test(m.name) &&
                !models.includes(m.name.replace(/^models\//, ''))
            );
            const preferred =
              candidates.find((m) => /gemini-4/i.test(m.name)) ||
              candidates.find((m) => /gemini-3\..*flash/i.test(m.name)) ||
              candidates.find((m) => /gemini.*flash/i.test(m.name)) ||
              candidates.find((m) => /gemini/i.test(m.name)) ||
              candidates[0];
            const discovered = preferred ? preferred.name.replace(/^models\//, '') : null;
            if (discovered && !models.includes(discovered)) {
              models.push(discovered);
            }
          }
        }
      }

      if (!aiData) {
        throw new Error(`Gemini API error (${lastStatus}): ${lastMsg}`);
      }
    } else {
      let res;
      try {
        res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ text }),
        });
      } catch (err) {
        if (controller.signal.aborted) {
          throw new Error(`Smart AI was too slow (>${Math.round(timeoutMs / 1000)}s).`);
        }
        throw new Error(err?.message || 'Could not reach Smart AI endpoint.');
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `AI endpoint unavailable (${res.status}).`);
      }
      aiData = data;
    }

    if (!aiData?.slots || typeof aiData.slots !== 'object' || !Object.keys(aiData.slots).some(id => Object.hasOwn(SLOT_MAP, id) && ['confirmed','unclear','missing'].includes(aiData.slots[id]?.status))) {
      throw new Error('AI returned an incomplete brief.');
    }
    return verifyAndBuildAnalysis(originalText, aiData);
  } finally {
    clearTimeout(timer);
  }
}
