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

  return refineBrief({
    originalText: original,
    cleanedText,
    projectType,
    activeSlots,
    items,
    states,
  });
}

// Apply the same evidence checks to local and model-generated drafts.
export function refineBrief(result) {
  const { originalText, cleanedText: text, states, items, activeSlots } = result;
  function put(id, label, evidence, status = 'confirmed') {
    const quotes = [evidence].flat().filter(Boolean);
    if (quotes.some(q => !quoteExists(originalText, q))) return;
    let item = states[id];
    if (!item) {
      const slot = SLOT_MAP[id] || { id, label, weight: 0 };
      activeSlots.push(slot);
      item = { id, weight: slot.weight };
      items.push(item);
      states[id] = item;
    }
    const value = quotes.join(', ');
    Object.assign(item, { label, value, originalValue: value, status, bucket: status,
      originalStatus: status, source: quotes.length ? 'original' : 'unresolved',
      quote: quotes[0] || null, quotes });
  }

  // Remove only the draft milestone before looking for a separate final date.
  const draft = /\b(?:(?:first|initial|1st)\s+)?(?:draft|mockup|preview)\b\s*(?:(?:is|due|needed|by|on|before|for)\s+|[:–-]\s*)*/gi;
  let finalText = text;
  for (const hit of text.matchAll(draft)) {
    const tail = text.slice(hit.index + hit[0].length);
    const weekday = /^(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
    const date = detectSlot({ ...SLOT_MAP.deadline, clear: [weekday, ...SLOT_MAP.deadline.clear].map(
      re => new RegExp('^(?:' + re.source + ')', 'i')
    ) }, tail, originalText);
    if (date.status !== 'confirmed' || !tail.startsWith(date.quote)) continue;
    const milestone = hit[0] + date.quote;
    put('draft_due', 'Draft deadline', milestone);
    finalText = finalText.replace(milestone, ' ');
  }
  if (states.draft_due) {
    const final = detectSlot(SLOT_MAP.deadline, finalText, originalText);
    put('deadline', 'Final delivery deadline', final.quote, final.status);
  }

  const formats = [];
  for (const m of text.matchAll(/\b(?:SVG|PNG|JPEG|JPG|PDF|EPS|PSD|WebP|TIFF|GIF)\b/gi)) {
    const prefix = text.slice(0, m.index).split(/[.!?;\n]/).pop();
    if (/\b(?:no|not|without|maybe|optional|possibly|avoid|excluding|instead of|(?:we|i) (?:will )?provide|send you|attached)\b/i.test(prefix) ||
        /^\s+(?:not needed|optional|nahi)/i.test(text.slice(m.index + m[0].length))) continue;
    const amount = prefix.match(/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+$/i);
    const format = (amount?.[0] || '') + m[0];
    if (!formats.some(f => f.toLowerCase() === format.toLowerCase())) formats.push(format);
  }
  if (formats.length) put('formats', 'File formats', formats);
  const counts = [...text.matchAll(/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?:initial|logo|design|colour|color)\s+)?(?:concepts?|options?|variants?|versions?|logos?|revisions?|posters?|banners?|mockups?|rounds? of revisions?)\b/gi)]
    .filter(m => !/\b(?:maybe|optional|no|without|possibly|not)\b/i.test(text.slice(0, m.index).split(/[.!?;\n]/).pop()))
    .map(m => m[0]);
  if (counts.length)
    put('counts', 'Requested quantities', [...new Set(counts)]);
  const uncertain = text.match(/\b(?:maybe|possibly|optional|might|perhaps)\b[^.!?\n]*?\bmascot\b/i);
  if (uncertain && states.content?.quote?.toLowerCase() === 'maybe')
    put('content', states.content.label, null, 'missing');
  if (uncertain && states.design) put('design', 'Design & Style', uncertain[0], 'unclear');

  if (states.content && ['website', 'app'].includes(result.projectType.id)) {
    const asset = detectSlot(SLOT_MAP.content, text, originalText);
    if (asset.status === 'confirmed' && /\b(?:photos?|images?|pictures?|pics?)\b/i.test(asset.quote)
        && !/\b(?:text|copy|content|logos?)\b/i.test(text)) {
      put('content', 'Photos', asset.quote);
      put('remaining_assets', SLOT_MAP.remaining_assets.label, null, 'missing');
    }
  }
  if (states.pages) {
    const names = text.match(SLOT_MAP.pages.clear[2]);
    const count = text.match(SLOT_MAP.pages.clear[0]);
    if (names && count) put('pages', 'Pages', [count[0], names[0]]);
  }
  if (states.features && /\b(?:no|without|nahi|not|do not|don['’]t)\b/i.test(text)) {
    const features = detectSlot(SLOT_MAP.features, text, originalText);
    if (features.quotes?.some(q => /\b(?:no|without|nahi|not|don['’]t)\b/i.test(q)))
      put('features', 'Features & exclusions', features.quotes);
  }

  const seen = new Set();
  if (result.customQuestions) result.customQuestions = result.customQuestions.filter(q => {
    const topic = (q.label + ' ' + q.text).toLowerCase();
    if (states.domain && /\b(?:domain|hosting|hosted|web host)\b/.test(topic)) return false;
    const key = q.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 2);
  return result;
}
