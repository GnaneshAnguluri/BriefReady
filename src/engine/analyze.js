import { PROJECT_TYPES, SLOT_MAP } from '../data/slots.js';
import { cleanEmailText, norm, quoteExists } from './text.js';

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds the exact substring in originalText matching the matched phrase (preserving case).
 */
function findExactSubstring(originalText, matchText) {
  if (!originalText || !matchText) return null;
  const idx = originalText.toLowerCase().indexOf(matchText.toLowerCase());
  if (idx !== -1) {
    return originalText.slice(idx, idx + matchText.length);
  }
  return quoteExists(originalText, matchText) ? matchText : null;
}

export function detectProjectType(cleanedText) {
  const lower = norm(cleanedText);
  for (const typeKey of ['logo', 'app', 'website']) {
    const pt = PROJECT_TYPES[typeKey];
    for (const kw of pt.keywords) {
      const re = new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'i');
      if (re.test(lower)) {
        return pt;
      }
    }
  }
  return PROJECT_TYPES.general;
}

export function detectSlot(slot, cleanedText, originalText) {
  // 1. Check clear patterns in cleanedText
  for (const re of slot.clear) {
    const match = cleanedText.match(re);
    if (match) {
      const exactQuote = findExactSubstring(originalText, match[0]);
      // Golden rule: Confirmed ONLY when quote is verified in original text
      if (exactQuote && quoteExists(originalText, exactQuote)) {
        return {
          status: 'confirmed',
          quote: exactQuote,
          value: exactQuote,
        };
      }
    }
  }

  // 2. Check vague words/phrases (longest phrases first to avoid partial hits)
  const sortedVague = [...slot.vague].sort((a, b) => b.length - a.length);
  for (const phrase of sortedVague) {
    const isAscii = /^[\x00-\x7F]+$/.test(phrase);
    const re = isAscii
      ? new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'i')
      : new RegExp(escapeRegExp(phrase), 'i');
    const match = cleanedText.match(re);
    if (match) {
      const exactQuote = findExactSubstring(originalText, match[0]);
      if (exactQuote && quoteExists(originalText, exactQuote)) {
        return {
          status: 'unclear',
          quote: exactQuote,
          value: exactQuote,
        };
      }
    }
  }

  // 3. Nothing matched -> Missing (never guess)
  return {
    status: 'missing',
    quote: null,
    value: '',
  };
}

export function analyzeMessage(originalText) {
  const original = String(originalText || '');
  const cleanedText = cleanEmailText(original);
  const projectType = detectProjectType(cleanedText);
  const activeSlots = projectType.slotIds.map((id) => SLOT_MAP[id]).filter(Boolean);

  const items = [];
  const states = {};

  for (const slot of activeSlots) {
    const res = detectSlot(slot, cleanedText, original);
    const item = {
      id: slot.id,
      label: slot.label,
      weight: slot.weight,
      value: res.value,
      originalValue: res.value,
      status: res.status,
      source: res.status === 'missing' ? 'unresolved' : 'original',
      quote: res.quote,
    };
    items.push(item);
    states[slot.id] = item;
  }

  return {
    originalText: original,
    cleanedText,
    projectType,
    activeSlots,
    items,
    states,
  };
}
