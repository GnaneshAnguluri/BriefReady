import { QUESTIONS, FOLLOWUP_QUESTIONS, getOptionLabel } from '../data/questions.js';
import { SLOT_MAP } from '../data/slots.js';
import { detectSlot } from './analyze.js';
import { cleanEmailText, quoteExists } from './text.js';

export function waUrl(to, text) {
  const cleanTo = String(to || '').replace(/[^\d]/g, '');
  if (cleanTo) {
    return `https://wa.me/${cleanTo}?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function smsUrl(to, text) {
  const cleanTo = String(to || '').replace(/[^\d]/g, '');
  return `sms:${cleanTo}?body=${encodeURIComponent(text)}`;
}

/**
 * Builds a short, readable client reply + machine-parseable [BR:...] code line.
 */
export function buildClientReplyText({
  ids,
  answers,
  followUps = {},
  aiQuestions = [],
  aiAnswers = {},
  extra = '',
  lang = 'en',
}) {
  const lines = [];
  const codeParts = [];
  const cleanCodeVal = (v) => String(v || '').replace(/[;=|\[\]]/g, ',').trim();

  for (const id of ids) {
    const val = answers[id];
    if (!val || (Array.isArray(val) && val.length === 0)) continue;
    const slotLabel = SLOT_MAP[id]?.label || id;
    if (Array.isArray(val)) {
      const readable = val.map((v) => getOptionLabel(id, v, lang)).join(', ');
      lines.push(`${slotLabel}: ${readable}`);
      codeParts.push(`${id}=${val.join('|')}`);
    } else {
      const readable = getOptionLabel(id, val, lang);
      lines.push(`${slotLabel}: ${readable}`);
      codeParts.push(`${id}=${val}`);
    }
  }

  for (const [fId, val] of Object.entries(followUps)) {
    if (!val || (Array.isArray(val) && val.length === 0)) continue;
    const fLabel =
      fId === 'payMethods' ? 'Payment' : fId === 'loginMethod' ? 'Login' : 'Priority';
    if (Array.isArray(val)) {
      const readable = val.map((v) => getOptionLabel(fId, v, lang)).join(', ');
      lines.push(`${fLabel}: ${readable}`);
      codeParts.push(`${fId}=${val.join('|')}`);
    } else {
      const readable = getOptionLabel(fId, val, lang);
      lines.push(`${fLabel}: ${readable}`);
      codeParts.push(`${fId}=${val}`);
    }
  }

  for (const aq of aiQuestions) {
    const ans = aiAnswers[aq.id];
    if (!ans || !String(ans).trim()) continue;
    const rawAns = String(ans).trim();
    const opts = Array.isArray(aq.options) ? aq.options : [];
    const optsMap = Array.isArray(aq.optionsMap) ? aq.optionsMap : [];
    let matchedIdx = opts.findIndex((o) => o === rawAns);
    if (matchedIdx === -1 && optsMap.length > 0) {
      matchedIdx = optsMap.findIndex(
        (m) => m && (m.en === rawAns || m.hi === rawAns || m.hing === rawAns)
      );
    }
    const canonicalAns = cleanCodeVal(
      matchedIdx >= 0 ? opts[matchedIdx] || optsMap[matchedIdx]?.en || rawAns : rawAns
    );
    if (!canonicalAns) continue;
    const dispLabel = aq.labelMap?.[lang] || aq.label;
    const dispAns =
      matchedIdx >= 0 && optsMap[matchedIdx]?.[lang]
        ? optsMap[matchedIdx][lang]
        : cleanCodeVal(rawAns);
    lines.push(`${dispLabel}: ${dispAns}`);
    codeParts.push(`${aq.id}=${canonicalAns}`);
  }

  const trimmedExtra = String(extra || '').trim();
  if (trimmedExtra) {
    lines.push(`Extra: ${trimmedExtra}`);
  }

  if (codeParts.length > 0) {
    lines.push(`[BR:${codeParts.join(';')}]`);
  }

  return lines.join('\n');
}

/**
 * Parses [BR:key=val|val2;...] code line, with safe best-effort fallback if missing.
 */
export function parseReply(text) {
  const raw = String(text || '').trim();
  if (!raw) {
    return {
      parsed: null,
      extraLines: [],
      isFallback: false,
      error: 'Please paste a client reply first.',
    };
  }

  const extraLines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^extra\s*:/i.test(l))
    .map((l) => l.replace(/^extra\s*:/i, '').trim())
    .filter(Boolean);

  const m = raw.match(/\[BR:([^\]]+)\]/i);
  if (m) {
    const entries = m[1]
      .split(';')
      .map((kv) => kv.trim())
      .filter(Boolean)
      .map((kv) => {
        const eqIdx = kv.indexOf('=');
        if (eqIdx === -1) return null;
        const k = kv.slice(0, eqIdx).trim();
        const v = kv.slice(eqIdx + 1).trim();
        return [k, v ? v.split('|').filter(Boolean) : []];
      })
      .filter(Boolean);

    return {
      parsed: Object.fromEntries(entries),
      extraLines,
      isFallback: false,
      error: null,
    };
  }

  // Best-effort fallback when [BR:...] code line is missing (Test #10)
  const fallbackParsed = {};
  const labelToId = Object.fromEntries(
    Object.values(SLOT_MAP).map((s) => [s.label.toLowerCase(), s.id])
  );
  labelToId['payment'] = 'payMethods';
  labelToId['login'] = 'loginMethod';
  labelToId['priority'] = 'mustHave';

  for (const line of raw.split(/\r?\n/)) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).trim().toLowerCase();
    const valPart = line.slice(colonIdx + 1).trim();
    if (!valPart || keyPart === 'extra') continue;
    const slotId = labelToId[keyPart];
    if (slotId) {
      fallbackParsed[slotId] = [valPart];
    }
  }

  const foundAny = Object.keys(fallbackParsed).length > 0 || extraLines.length > 0;
  return {
    parsed: foundAny ? fallbackParsed : null,
    extraLines,
    isFallback: true,
    error: foundAny
      ? null
      : 'No [BR:...] code line found. Could not auto-match structured answers — please review or edit manually.',
  };
}

/**
 * Merges parsed client reply into brief items and returns updated items, followUpDetails, and extraRequests.
 */
export function mergeReplyIntoBrief(briefItems, replyText, { allowNatural = false, aiQuestions = [] } = {}) {
  const { parsed, extraLines, isFallback, error } = parseReply(replyText);
  if (!parsed && extraLines.length === 0) {
    if (allowNatural) {
      const rawReply = String(replyText || '');
      const cleanedReply = cleanEmailText(rawReply);
      let matchedCount = 0;
      const updatedItems = briefItems.map((item) => {
        if (item.status === 'confirmed') return item;
        const slot = SLOT_MAP[item.id];
        if (!slot) return item;
        const hit = detectSlot(slot, cleanedReply, rawReply);
        if (hit && hit.status === 'confirmed' && hit.value) {
          matchedCount++;
          return {
            ...item,
            value: hit.value,
            originalValue: hit.value,
            status: 'confirmed',
            bucket: 'confirmed',
            originalStatus: 'confirmed',
            source: 'client',
            quote: `Client replied: "${hit.quote || hit.value}"`,
            quotes: [],
            earlierQuote: item.quote || null,
          };
        }
        return item;
      });
      if (matchedCount > 0) {
        return {
          items: updatedItems,
          followUpDetails: [],
          extraRequests: [],
          isFallback: true,
          naturalMatched: matchedCount,
          error: null,
        };
      }
    }

    return {
      items: briefItems,
      followUpDetails: [],
      extraRequests: extraLines,
      isFallback,
      error,
    };
  }

  const followUpDetails = [];
  if (parsed) {
    for (const fId of ['payMethods', 'loginMethod', 'mustHave']) {
      if (parsed[fId] && parsed[fId].length > 0) {
        const readable = parsed[fId]
          .map((optId) =>
            FOLLOWUP_QUESTIONS[fId] ? getOptionLabel(fId, optId, 'en') : optId
          )
          .join(', ');
        const label =
          fId === 'payMethods'
            ? 'Payment Methods'
            : fId === 'loginMethod'
              ? 'Login Method'
              : 'Budget Priority';
        followUpDetails.push({ id: fId, label, value: readable });
      }
    }
    const aiQMap = Object.fromEntries((aiQuestions || []).map((q) => [q.id, q.label]));
    for (const [k, vals] of Object.entries(parsed)) {
      if (k.startsWith('ai_q_') && Array.isArray(vals) && vals.length > 0) {
        followUpDetails.push({
          id: k,
          label: aiQMap[k] || 'Project detail',
          value: vals.join(', '),
        });
      }
    }
  }

  const updatedItems = briefItems.map((item) => {
    const ansArr = parsed?.[item.id];
    if (!ansArr || ansArr.length === 0) return item;

    const readable = ansArr
      .map((optId) => (QUESTIONS[item.id] ? getOptionLabel(item.id, optId, 'en') : optId))
      .join(', ');

    return {
      ...item,
      value: readable,
      originalValue: readable,
      status: 'confirmed',
      bucket: 'confirmed',
      originalStatus: 'confirmed',
      source: 'client',
      // The evidence is now the client's own answer, not a phrase in the request
      quote: `Client selected: ${readable}`,
      quotes: [],
      earlierQuote: item.quote || null,
    };
  });

  return {
    items: updatedItems,
    followUpDetails,
    extraRequests: extraLines,
    isFallback,
    error,
  };
}

/**
 * Merges verified AI-extracted slots from a natural client reply into briefItems.
 */
export function mergeAIExtractedReply(briefItems, replyText, aiAnalysis) {
  let matchedCount = 0;
  const updatedItems = briefItems.map((item) => {
    if (item.status === 'confirmed') return item;
    const hit = aiAnalysis?.states?.[item.id];
    if (hit && hit.status === 'confirmed' && hit.quote && quoteExists(replyText, hit.quote)) {
      matchedCount++;
      const val = hit.value || hit.quote;
      return {
        ...item,
        value: val,
        originalValue: val,
        status: 'confirmed',
        bucket: 'confirmed',
        originalStatus: 'confirmed',
        source: 'client',
        quote: `Client replied: "${hit.quote}"`,
        quotes: [],
        earlierQuote: item.quote || null,
      };
    }
    return item;
  });
  return { items: updatedItems, matchedCount };
}

/**
 * Builds deliverables checklist strictly from confirmed/client-answered items.
 */
export function buildDeliverables(briefItems, followUpDetails = [], extraRequests = []) {
  const confirmedDeliverables = [];
  const pendingItems = [];

  for (const item of briefItems) {
    if (item.status === 'confirmed' && item.value) {
      const slot = SLOT_MAP[item.id];
      const text = slot?.deliverableTemplate
        ? slot.deliverableTemplate(item.value)
        : `${item.label}: ${item.value}`;
      confirmedDeliverables.push({
        id: item.id,
        text,
        source: item.source,
      });
    } else {
      pendingItems.push({
        id: item.id,
        label: item.label,
        status: item.status,
        value: item.value,
      });
    }
  }

  for (const f of followUpDetails) {
    confirmedDeliverables.push({
      id: f.id,
      text: `${f.label}: ${f.value}`,
      source: 'client',
    });
  }

  const extraApprovals = extraRequests.map((req, idx) => ({
    id: `extra_${idx}`,
    text: req,
    status: 'pending_approval',
  }));

  return { confirmedDeliverables, pendingItems, extraApprovals };
}

/**
 * Formats the complete brief as clean plain text for 1-click Copy.
 */
export function formatBriefForCopy({
  projectType,
  score,
  light,
  briefItems,
  deliverables,
}) {
  const lines = [
    `PROJECT BRIEF — ${projectType.label.toUpperCase()}`,
    `Clarity Score: ${score}% (${light.toUpperCase()})`,
    '',
    '--- SUMMARY ---',
  ];

  for (const item of briefItems) {
    const srcTag =
      item.status === 'assumption'
        ? 'ASSUMPTION'
        : item.status === 'missing'
          ? 'UNRESOLVED'
          : item.source.toUpperCase();
    const val = item.value || 'Missing';
    lines.push(`• ${item.label}: ${val} [${srcTag}]`);
  }

  if (deliverables.confirmedDeliverables.length > 0) {
    lines.push('', '--- DELIVERABLES CHECKLIST ---');
    for (const d of deliverables.confirmedDeliverables) {
      lines.push(`[✓] ${d.text} (${d.source})`);
    }
  }

  if (deliverables.pendingItems.length > 0) {
    lines.push('', '--- PENDING CLARIFICATION ---');
    for (const p of deliverables.pendingItems) {
      lines.push(`[ ] ${p.label} (${p.status})`);
    }
  }

  if (deliverables.extraApprovals.length > 0) {
    lines.push('', '--- EXTRA REQUESTS (PENDING APPROVAL) ---');
    for (const e of deliverables.extraApprovals) {
      lines.push(`[?] ${e.text}`);
    }
  }

  return lines.join('\n');
}
