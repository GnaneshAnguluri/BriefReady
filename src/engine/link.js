// Hash-based link encoder & decoder (no backend required)

/**
 * Builds the client form link. `quotes` (optional) maps slot id -> the vague
 * words the client used, so the form can say: You mentioned "quickly"...
 * The link keeps the current path, so it also works when the app is deployed
 * under a sub-path (e.g. GitHub Pages).
 */
export function makeLink(ids, lang = 'en', to = '', quotes = {}) {
  const cleanTo = String(to || '').replace(/[^\d]/g, '');
  const base =
    typeof window !== 'undefined' && window.location
      ? window.location.origin + window.location.pathname
      : '/';
  const p = new URLSearchParams();
  p.set('form', ids.join(','));
  p.set('lang', lang);
  p.set('to', cleanTo);
  const q = Object.fromEntries(
    Object.entries(quotes || {}).filter(([id, v]) => ids.includes(id) && v)
  );
  if (Object.keys(q).length > 0) p.set('q', JSON.stringify(q));
  return `${base}#${p.toString()}`;
}

export function readLink(hashStr) {
  const rawHash =
    hashStr !== undefined
      ? hashStr
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';

  if (!rawHash || !rawHash.includes('form=')) {
    return { isForm: false, ids: [], lang: 'en', to: '', quotes: {} };
  }

  const p = new URLSearchParams(rawHash.replace(/^#/, ''));
  const ids = (p.get('form') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let quotes = {};
  try {
    const parsed = JSON.parse(p.get('q') || '{}');
    if (parsed && typeof parsed === 'object') {
      quotes = Object.fromEntries(
        Object.entries(parsed).filter(([, v]) => typeof v === 'string' && v.length <= 80)
      );
    }
  } catch {
    quotes = {};
  }

  return {
    isForm: true,
    ids,
    lang: p.get('lang') || 'en',
    to: p.get('to') || '',
    quotes,
  };
}
