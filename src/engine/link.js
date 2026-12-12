// Hash-based link encoder & decoder (no backend required)

/**
 * Builds the client form link. `quotes` (optional) maps slot id -> the vague
 * words the client used, so the form can say: You mentioned "quickly"...
 * The link keeps the current path, so it also works when the app is deployed
 * under a sub-path (e.g. GitHub Pages).
 */
export function makeLink(ids, lang = 'en', to = '', quotes = {}, customPrompts = {}, aiQuestions = []) {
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
  const ed = Object.fromEntries(
    Object.entries(customPrompts || {}).filter(([id, v]) => ids.includes(id) && typeof v === 'string' && v.trim())
  );
  if (Object.keys(ed).length > 0) p.set('ed', JSON.stringify(ed));
  const aiq = (aiQuestions || [])
    .filter((item) => item && item.text && String(item.text).trim())
    .slice(0, 2)
    .map((item, idx) => ({
      i: String(item.id || `ai_q_${idx + 1}`).slice(0, 24),
      l: String(item.label || 'Project detail').slice(0, 40),
      q: String(item.text).trim().slice(0, 180),
      o: Array.isArray(item.options)
        ? item.options.filter((opt) => typeof opt === 'string' && opt.trim()).slice(0, 4).map((opt) => opt.slice(0, 50))
        : [],
    }));
  if (aiq.length > 0) p.set('aiq', JSON.stringify(aiq));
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
    return { isForm: false, ids: [], lang: 'en', to: '', quotes: {}, customPrompts: {}, aiQuestions: [] };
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

  let customPrompts = {};
  try {
    const parsedEd = JSON.parse(p.get('ed') || '{}');
    if (parsedEd && typeof parsedEd === 'object') {
      customPrompts = Object.fromEntries(
        Object.entries(parsedEd).filter(([, v]) => typeof v === 'string' && v.length <= 240)
      );
    }
  } catch {
    customPrompts = {};
  }

  let aiQuestions = [];
  try {
    const parsedAiq = JSON.parse(p.get('aiq') || '[]');
    if (Array.isArray(parsedAiq)) {
      aiQuestions = parsedAiq
        .filter((x) => x && typeof x.q === 'string' && x.q.trim())
        .slice(0, 2)
        .map((x, idx) => ({
          id: typeof x.i === 'string' && x.i.trim() ? x.i.trim() : `ai_q_${idx + 1}`,
          label: typeof x.l === 'string' && x.l.trim() ? x.l.trim() : 'Project detail',
          text: x.q.trim(),
          options: Array.isArray(x.o) ? x.o.filter((opt) => typeof opt === 'string' && opt.trim()).slice(0, 4) : [],
        }));
    }
  } catch {
    aiQuestions = [];
  }

  return {
    isForm: true,
    ids,
    lang: p.get('lang') || 'en',
    to: p.get('to') || '',
    quotes,
    customPrompts,
    aiQuestions,
  };
}
