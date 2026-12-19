// Hash-based link encoder & decoder (no backend required)

/**
 * Builds the client form link. `quotes` (optional) maps slot id -> the vague
 * words the client used, so the form can say: You mentioned "quickly"...
 * The link keeps the current path, so it also works when the app is deployed
 * under a sub-path (e.g. GitHub Pages).
 */
export function makeLink(
  ids,
  lang = 'en',
  to = '',
  quotes = {},
  customPrompts = {},
  aiQuestions = [],
  rid = ''
) {
  const cleanTo = String(to || '').replace(/[^\d]/g, '');
  const base =
    typeof window !== 'undefined' && window.location
      ? window.location.origin + window.location.pathname
      : '/';
  const p = new URLSearchParams();
  p.set('form', ids.join(','));
  p.set('lang', lang);
  p.set('to', cleanTo);
  if (rid && String(rid).trim()) p.set('rid', String(rid).trim());
  const q = Object.fromEntries(
    Object.entries(quotes || {}).filter(([id, v]) => ids.includes(id) && v)
  );
  if (Object.keys(q).length > 0) p.set('q', JSON.stringify(q));
  const ed = Object.fromEntries(
    Object.entries(customPrompts || {}).filter(([id, v]) => ids.includes(id) && typeof v === 'string' && v.trim())
  );
  if (Object.keys(ed).length > 0) p.set('ed', JSON.stringify(ed));
  const aiq = (aiQuestions || [])
    .filter((item) => item && (item.text || item.textMap) && (typeof item.text === 'string' ? item.text.trim() : true))
    .slice(0, 2)
    .map((item, idx) => {
      const textVal = item.textMap || (typeof item.text === 'object' ? item.text : String(item.text).trim().slice(0, 180));
      const labelVal = item.labelMap || (typeof item.label === 'object' ? item.label : String(item.label || 'Project detail').slice(0, 40));
      const optsVal = item.optionsMap
        ? item.optionsMap.slice(0, 4)
        : Array.isArray(item.options)
          ? item.options.filter((opt) => typeof opt === 'string' && opt.trim()).slice(0, 4).map((opt) => opt.slice(0, 50))
          : [];
      return {
        i: String(item.id || `ai_q_${idx + 1}`).slice(0, 24),
        l: labelVal,
        q: textVal,
        o: optsVal,
      };
    });
  if (aiq.length > 0) p.set('aiq', JSON.stringify(aiq));
  return `${base}#${p.toString()}`;
}

export function makeApprovalLink({
  projectTypeLabel = 'Project',
  confirmedItems = [],
  checklist = [],
  extras = [],
  lang = 'en',
  to = '',
  rid = '',
} = {}) {
  const cleanTo = String(to || '').replace(/[^\d]/g, '');
  const base =
    typeof window !== 'undefined' && window.location
      ? window.location.origin + window.location.pathname
      : '/';
  const payload = {
    p: String(projectTypeLabel || 'Project').slice(0, 40),
    c: (confirmedItems || [])
      .filter((it) => it && it.label && it.value)
      .slice(0, 12)
      .map((it) => ({
        l: String(it.label).slice(0, 32),
        v: String(it.value).slice(0, 100),
      })),
    d: (checklist || [])
      .filter(Boolean)
      .slice(0, 16)
      .map((t) => String(t).slice(0, 110)),
    e: (extras || [])
      .filter((ex) => ex && ex.text)
      .slice(0, 8)
      .map((ex, idx) => ({
        i: String(ex.id || `extra_${idx + 1}`).slice(0, 24),
        t: String(ex.text).slice(0, 100),
      })),
  };
  const p = new URLSearchParams();
  p.set('approve', JSON.stringify(payload));
  p.set('lang', lang);
  if (cleanTo) p.set('to', cleanTo);
  if (rid && String(rid).trim()) p.set('rid', String(rid).trim());
  return `${base}#${p.toString()}`;
}

export function readLink(hashStr) {
  const rawHash =
    hashStr !== undefined
      ? hashStr
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';

  if (rawHash && rawHash.includes('approve=')) {
    const p = new URLSearchParams(rawHash.replace(/^#/, ''));
    let parsed = {};
    try {
      parsed = JSON.parse(p.get('approve') || '{}') || {};
    } catch {
      parsed = {};
    }
    return {
      isForm: false,
      isApproval: true,
      ids: [],
      lang: p.get('lang') || 'en',
      to: p.get('to') || '',
      rid: p.get('rid') || '',
      quotes: {},
      customPrompts: {},
      aiQuestions: [],
      approvalPayload: {
        projectTypeLabel: typeof parsed.p === 'string' ? parsed.p : 'Project',
        confirmedItems: Array.isArray(parsed.c)
          ? parsed.c.map((x) => ({ label: String(x.l || ''), value: String(x.v || '') })).filter((x) => x.label && x.value)
          : [],
        checklist: Array.isArray(parsed.d) ? parsed.d.map((x) => String(x)).filter(Boolean) : [],
        extras: Array.isArray(parsed.e)
          ? parsed.e.map((x, idx) => ({ id: String(x.i || `extra_${idx + 1}`), text: String(x.t || '') })).filter((x) => x.text)
          : [],
      },
    };
  }

  if (!rawHash || !rawHash.includes('form=')) {
    return { isForm: false, isApproval: false, ids: [], lang: 'en', to: '', rid: '', quotes: {}, customPrompts: {}, aiQuestions: [] };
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

  const pickLoc = (val, fallback = '') => {
    if (typeof val === 'string') return val.trim();
    if (val && typeof val === 'object') {
      return {
        en: typeof val.en === 'string' ? val.en.trim() : fallback,
        hi: typeof val.hi === 'string' ? val.hi.trim() : (val.en || fallback),
        hing: typeof val.hing === 'string' ? val.hing.trim() : (val.en || fallback),
      };
    }
    return fallback;
  };

  let aiQuestions = [];
  try {
    const parsedAiq = JSON.parse(p.get('aiq') || '[]');
    if (Array.isArray(parsedAiq)) {
      aiQuestions = parsedAiq
        .filter((x) => x && (typeof x.q === 'string' ? x.q.trim() : x.q && typeof x.q === 'object'))
        .slice(0, 2)
        .map((x, idx) => {
          const textLoc = pickLoc(x.q);
          const labelLoc = pickLoc(x.l, 'Project detail');
          const optsLoc = Array.isArray(x.o)
            ? x.o
                .map((opt) => pickLoc(opt))
                .filter((opt) => (typeof opt === 'string' ? opt : opt?.en))
                .slice(0, 4)
            : [];
          return {
            id: typeof x.i === 'string' && x.i.trim() ? x.i.trim() : `ai_q_${idx + 1}`,
            label: typeof labelLoc === 'string' ? labelLoc : labelLoc.en,
            labelMap: typeof labelLoc === 'object' ? labelLoc : null,
            text: typeof textLoc === 'string' ? textLoc : textLoc.en,
            textMap: typeof textLoc === 'object' ? textLoc : null,
            options: optsLoc.map((opt) => (typeof opt === 'string' ? opt : opt.en)),
            optionsMap: optsLoc.length > 0 && optsLoc.every((opt) => typeof opt === 'object') ? optsLoc : null,
          };
        });
    }
  } catch {
    aiQuestions = [];
  }

  return {
    isForm: true,
    isApproval: false,
    ids,
    lang: p.get('lang') || 'en',
    to: p.get('to') || '',
    rid: p.get('rid') || '',
    quotes,
    customPrompts,
    aiQuestions,
  };
}
