// Flags inputs that are stated clearly but look unrealistic, so the freelancer
// checks them with the client. These are warnings, never changes to the brief.

const BIG_BRANDS = /\b(amazon|flipkart|myntra|swiggy|zomato|uber|ola|netflix|youtube|instagram|facebook|airbnb|apple|google|paytm)\b/i;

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
  const kind = projectType?.label?.toLowerCase() || 'project';
  const fromRequest = (it) => it && it.source === 'original' && it.status !== 'assumption';

  const dl = byId.deadline;
  if (fromRequest(dl) && dl.status === 'confirmed') {
    const h = deadlineHours(dl.quote);
    if (h !== null && h <= 48 && projectType?.id !== 'general') {
      risks.push({
        id: 'deadline',
        text: `"${dl.quote}" is a very short deadline for a ${kind}. Confirm it is realistic before agreeing.`,
      });
    }
  }

  const bg = byId.budget;
  if (fromRequest(bg) && bg.status === 'confirmed') {
    const a = parseAmount(bg.quote);
    if (a && ((a.currency === 'inr' && a.amount < 1000) || (a.currency === 'usd' && a.amount < 20))) {
      risks.push({
        id: 'budget',
        text: `"${bg.quote}" looks very low for a ${kind}. Check the amount and the currency with the client.`,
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
