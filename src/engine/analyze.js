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

/**
 * Detects the project type and returns it with `quote`: the exact words in the
 * client's message that named it (null for a general project).
 */
export function detectProjectType(cleanedText, originalText = cleanedText) {
  // The project type mentioned EARLIEST in the message wins
  // ("logo for my website" -> logo, "website with a logo" -> website).
  // On a tie at the same position, the longer keyword wins ("web app" beats "app").
  let best = null;
  for (const pt of Object.values(PROJECT_TYPES)) {
    for (const kw of pt.keywords) {
      const re = new RegExp(`\\b${escapeRegExp(kw).replace(/\\ /g, '\\s*').replace(/ /g, '\\s*')}\\b`, 'i');
      const m = re.exec(cleanedText);
      if (!m) continue;
      const better =
        !best || m.index < best.index || (m.index === best.index && m[0].length > best.text.length);
      if (better) best = { pt, index: m.index, text: m[0] };
    }
  }
  if (!best) return { ...PROJECT_TYPES.general, quote: null };
  const quote = findExactSubstring(originalText, best.text);
  return { ...best.pt, quote: quote && quoteExists(originalText, quote) ? quote : null };
}

export function detectSlot(slot, cleanedText, originalText) {
  // 0. Multi-value slots (e.g. features) collect every distinct match
  if (slot.multi) {
    const found = [];
    for (const re of slot.clear) {
      const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
      for (const m of cleanedText.matchAll(g)) {
        const q = findExactSubstring(originalText, m[0]);
        if (q && quoteExists(originalText, q) && !found.some((f) => norm(f) === norm(q))) {
          found.push(q);
        }
      }
    }
    if (found.length > 0) {
      return { status: 'confirmed', quote: found[0], quotes: found, value: found.join(', ') };
    }
  }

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
  const projectType = detectProjectType(cleanedText, original);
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
      // `bucket` = the section the item is shown in. It changes only on explicit
      // actions (analyze, verify quote, merge reply), never while the user types.
      bucket: res.status,
      originalStatus: res.status,
      source: res.status === 'missing' ? 'unresolved' : 'original',
      quote: res.quote,
      quotes: res.quotes || (res.quote ? [res.quote] : []),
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
