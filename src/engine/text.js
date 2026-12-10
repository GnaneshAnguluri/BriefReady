// Text normalization, email cleanup, quote verification, and quote-lock helpers

export const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const quoteExists = (msg, q) => {
  if (!msg || !q) return false;
  return norm(msg).includes(norm(q));
};

/**
 * Strips email subject, greeting, and signature lines for cleaner detection.
 * Never mutates the original text, which remains the source of truth for quotes.
 */
export function cleanEmailText(raw) {
  if (!raw) return '';
  const lines = String(raw).split(/\r?\n/);
  const cleaned = [];
  let inSignature = false;

  const subjectRe = /^(?:subject|re|fwd|fw)\s*:/i;
  const greetingRe = /^(?:hi|hello|hey|dear|namaste|namaskar|good\s+(?:morning|afternoon|evening))\b[,\s\w.!]*$/i;
  const sigStartRe = /^(?:thanks(?:\s*(?:&|and)\s*regards)?|thank\s+you|regards|best(?:\s+regards)?|warm\s+regards|sincerely|cheers|sent\s+from\s+my\s+(?:iphone|android|mobile)|--)[,\s.!]*$/i;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      if (!inSignature) cleaned.push('');
      continue;
    }
    if (i < 3 && subjectRe.test(trimmed)) continue;
    if (i < 4 && greetingRe.test(trimmed)) continue;
    if (sigStartRe.test(trimmed)) {
      inSignature = true;
      continue;
    }
    if (inSignature) continue;
    cleaned.push(lines[i]);
  }

  return cleaned.join('\n').trim() || String(raw).trim();
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'to',
  'for',
  'and',
  'of',
  'in',
  'on',
  'with',
  'hai',
  'ka',
  'ki',
  'ke',
  'ko',
  'se',
  'chahiye',
]);

const MONTH_ALIASES = {
  jan: 'january',
  feb: 'february',
  mar: 'march',
  apr: 'april',
  jun: 'june',
  jul: 'july',
  aug: 'august',
  sep: 'september',
  sept: 'september',
  oct: 'october',
  nov: 'november',
  dec: 'december',
};

const normalizeToken = (w) => {
  const ord = w.replace(/^(\d+)(?:st|nd|rd|th)$/, '$1');
  if (MONTH_ALIASES[ord]) return MONTH_ALIASES[ord];
  return ord;
};

const tokenize = (s) =>
  norm(s)
    .split(/[^\p{L}\p{N}]+/u)
    .map(normalizeToken)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));

/**
 * Quote-lock check: compares newly added words in `edited` against `originalValue`.
 * Returns true only if every newly introduced word is supported by `quote`.
 */
export function stillSupported(originalValue, editedValue, quote) {
  if (!quote) return false;
  const oldTokens = new Set(tokenize(originalValue));
  const qTokens = new Set(tokenize(quote));
  const qNorm = norm(quote);
  const newTokens = tokenize(editedValue).filter((w) => !oldTokens.has(w));
  if (newTokens.length === 0) return true;
  return newTokens.every((w) => qTokens.has(w) || qNorm.includes(w));
}
