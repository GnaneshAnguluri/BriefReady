// Hash-based link encoder & decoder (no backend required)

export function makeLink(ids, lang = 'en', to = '') {
  const cleanTo = String(to || '').replace(/[^\d]/g, '');
  const origin =
    typeof window !== 'undefined' && window.location ? window.location.origin : '';
  return (
    origin +
    '/#form=' +
    ids.join(',') +
    '&lang=' +
    encodeURIComponent(lang) +
    '&to=' +
    encodeURIComponent(cleanTo)
  );
}

export function readLink(hashStr) {
  const rawHash =
    hashStr !== undefined
      ? hashStr
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';

  if (!rawHash || !rawHash.includes('form=')) {
    return { isForm: false, ids: [], lang: 'en', to: '' };
  }

  const p = new URLSearchParams(rawHash.replace(/^#/, ''));
  const ids = (p.get('form') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    isForm: true,
    ids,
    lang: p.get('lang') || 'en',
    to: p.get('to') || '',
  };
}
