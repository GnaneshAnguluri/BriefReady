import { FOLLOWUPS, QUESTIONS } from '../data/questions.js';
import { SLOT_MAP } from '../data/slots.js';

/**
 * Turns picked slots into readable client questions (for the freelancer's
 * view and the copied brief). `edits` maps slot id -> freelancer's own wording.
 */
export function buildQuestionList(picked, lang = 'en', edits = {}) {
  return picked
    .filter((p) => QUESTIONS[p.id])
    .map((p) => {
      const bank = QUESTIONS[p.id];
      const template =
        p.reason === 'unclear' && p.quote
          ? (bank.vague[lang] || bank.vague.en).replace('{quote}', p.quote)
          : bank.missing[lang] || bank.missing.en;
      const weight = SLOT_MAP[p.id]?.weight || 0;
      return {
        id: p.id,
        label: SLOT_MAP[p.id]?.label || p.id,
        reason: p.reason,
        quote: p.quote,
        priority: weight >= 8 ? 'must' : 'nice',
        text: edits[p.id] ?? template,
        defaultText: template,
        options: bank.options.map((o) => o[lang] || o.en),
        multi: bank.type === 'multi',
      };
    });
}

/**
 * Picks up to `max` unresolved (unclear or missing) slots ordered by importance.
 * Unclear slots receive a +2 priority boost over missing slots of equal weight.
 */
export function pickQuestions(slots, states, max = 7) {
  return slots
    .filter((s) => states[s.id]?.status !== 'confirmed')
    .map((s) => ({
      id: s.id,
      reason: states[s.id]?.status === 'unclear' ? 'unclear' : 'missing',
      quote: states[s.id]?.quote || null,
      score: s.weight + (states[s.id]?.status === 'unclear' ? 2 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}

/**
 * Evaluates which follow-up questions should be shown based on current client answers.
 */
export function getActiveFollowUps(answers) {
  const active = [];
  for (const rule of FOLLOWUPS) {
    const val = answers[rule.when.slot];
    if (!val) continue;
    if (rule.when.has) {
      const arr = Array.isArray(val) ? val : [val];
      if (arr.includes(rule.when.has)) {
        active.push(rule.ask);
      }
    } else if (rule.when.value) {
      if (val === rule.when.value) {
        active.push(rule.ask);
      }
    }
  }
  return active;
}
