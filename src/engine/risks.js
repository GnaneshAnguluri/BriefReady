// Flags inputs that are stated clearly but look unrealistic, so the freelancer
// checks them with the client. These are warnings, never changes to the brief.

const BIG_BRANDS = /\b(amazon|flipkart|myntra|swiggy|zomato|uber|ola|netflix|youtube|instagram|facebook|airbnb|apple|google|paytm)\b/i;
const COMPLEX_FEATURES = /\b(payment|payments|upi|checkout|login|auth|admin|dashboard|online\s*order\w*|inventory|booking)\b/i;

const THRESHOLDS = {
  app: { minHours: 120, minInr: 10000, minUsd: 150 },
  website: { minHours: 48, minInr: 3000, minUsd: 50 },
  logo: { minHours: 24, minInr: 1000, minUsd: 20 },
  social: { minHours: 24, minInr: 500, minUsd: 10 },
  video: { minHours: 24, minInr: 500, minUsd: 10 },
  writing: { minHours: 24, minInr: 500, minUsd: 10 },
  general: { minHours: 0, minInr: 500, minUsd: 10 },
};

function parseAmount(text) {
  const t = String(text || '').toLowerCase();
  const m = t.match(/(\d[\d,]*(?:\.\d+)?)\s*(k|lakh|lakhs|lac|lacs|thousand|hazar|hazaar|grand)?/);
  if (!m) return null;
  let n = parseFloat(m[1].replace(/,/g, ''));
  const mult = m[2] || '';
  if (/^(k|thousand|hazar|hazaar|grand)$/.test(mult)) n *= 1000;
  if (/^(lakh|lakhs|lac|lacs)$/.test(mult)) n *= 100000;
  const usd = /\$|usd|dollar|bucks/.test(t);
  return { amount: n, currency: usd ? 'usd' : 'inr' };
}

const WORD_NUM = { a: 1, an: 1, one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3 };

function deadlineHours(text) {
  const t = String(text || '').toLowerCase();
  if (/\b(today|tonight|aaj)\b/.test(t)) return 12;
  if (/\b(tomorrow|kal)\b/.test(t)) return 24;
  const m = t.match(/(\d+(?:\.\d+)?|a|an|one|ek|two|do|three|teen)\s*(?:-|to)?\s*(?:\d+\s*)?(hours?|hrs?|ghante|ghanta|din|days?)/);
  if (!m) return null;
  const n = WORD_NUM[m[1]] ?? parseFloat(m[1]);
  return /hour|hr|ghant/.test(m[2]) ? n : n * 24;
}

export function findRisks(projectType, items) {
  const risks = [];
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const ptId = projectType?.id || 'general';
  const kind = projectType?.label?.toLowerCase() || 'project';
  const fromRequest = (it) => it && it.source === 'original' && it.status !== 'assumption';

  const base = THRESHOLDS[ptId] || THRESHOLDS.general;
  const ft = byId.features;
  const hasComplex = ft?.status === 'confirmed' && COMPLEX_FEATURES.test(`${ft.value} ${ft.quote || ''}`);
  const minHours = ptId === 'website' && hasComplex ? 96 : base.minHours;
  const minInr = ptId === 'website' && hasComplex ? 8000 : base.minInr;
  const minUsd = ptId === 'website' && hasComplex ? 100 : base.minUsd;

  const dl = byId.deadline;
  if (fromRequest(dl) && dl.status === 'confirmed' && minHours > 0) {
    const h = deadlineHours(dl.quote || dl.value);
    if (h !== null && h <= minHours) {
      risks.push({
        id: 'deadline',
        text: `"${dl.quote || dl.value}" is a very short deadline for a ${hasComplex ? `feature-rich ${kind}` : kind}. Confirm it is realistic before agreeing.`,
      });
    }
  }

  const bg = byId.budget;
  if (fromRequest(bg) && bg.status === 'confirmed') {
    const a = parseAmount(bg.quote || bg.value);
    if (a && ((a.currency === 'inr' && a.amount < minInr) || (a.currency === 'usd' && a.amount < minUsd))) {
      risks.push({
        id: 'budget',
        text: `"${bg.quote || bg.value}" looks very low for a ${hasComplex ? `feature-rich ${kind}` : kind}. Check the scope and budget with the client.`,
      });
    }
  }

  const ds = byId.design;
  const brand = ds?.quote && ds.source === 'original' ? ds.quote.match(BIG_BRANDS) : null;
  if (brand) {
    risks.push({
      id: 'scope',
      text: `"${ds.quote}" compares the project to ${brand[1][0].toUpperCase()}${brand[1].slice(1)}, which suggests a very large scope. Agree on a smaller first version.`,
    });
  }

  return risks;
}
