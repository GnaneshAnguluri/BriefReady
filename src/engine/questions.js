import { FOLLOWUPS } from '../data/questions.js';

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
