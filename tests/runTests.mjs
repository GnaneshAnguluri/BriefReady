import assert from 'node:assert/strict';
import { analyzeMessage } from '../src/engine/analyze.js';
import { verifyAndBuildAnalysis } from '../src/engine/aiAnalyze.js';
import { clarity, trafficLight } from '../src/engine/score.js';
import { pickQuestions, getActiveFollowUps } from '../src/engine/questions.js';
import { readLink } from '../src/engine/link.js';
import { stillSupported, quoteExists } from '../src/engine/text.js';
import {
  buildClientReplyText,
  mergeReplyIntoBrief,
  buildDeliverables,
} from '../src/engine/reply.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// Golden Rule: every confirmed item must have its quote in original text
function assertNoInvention(res) {
  for (const item of res.items) {
    if (item.status === 'confirmed') {
      assert.ok(
        item.quote && quoteExists(res.originalText, item.quote),
        `No-Invention violated for ${item.id}: quote=${item.quote}`
      );
    }
  }
}

// 1. Build a modern website quickly.
test('Case 1: Vague website message', () => {
  const res = analyzeMessage('Build a modern website quickly.');
  assertNoInvention(res);
  assert.equal(res.projectType.id, 'website');
  assert.equal(res.states.design.status, 'unclear');
  assert.equal(res.states.deadline.status, 'unclear');
  assert.equal(res.states.pages.status, 'missing');
  assert.equal(res.states.features.status, 'missing');
  assert.equal(res.states.content.status, 'missing');
  assert.equal(res.states.budget.status, 'missing');
  assert.equal(res.states.definition_of_done.status, 'missing');
  assert.equal(clarity(res.activeSlots, res.states), 0);
  assert.equal(trafficLight(0), 'red');
});

// 2. Bakery website, online ordering, by 20 Dec, cousin will send photos
test('Case 2: Bakery website partial details', () => {
  const res = analyzeMessage(
    'Bakery website, online ordering, by 20 Dec, cousin will send photos'
  );
  assertNoInvention(res);
  assert.equal(res.projectType.id, 'website');
  assert.equal(res.states.deadline.status, 'confirmed');
  assert.equal(res.states.features.status, 'confirmed');
  assert.equal(res.states.content.status, 'confirmed');
  assert.equal(res.states.budget.status, 'missing');
  assert.equal(res.states.pages.status, 'missing');
});

// 3. Bhai ek simple sa website chahiye, jaldi, Amazon jaisa
test('Case 3: Hinglish vague message', () => {
  const res = analyzeMessage('Bhai ek simple sa website chahiye, jaldi, Amazon jaisa');
  assertNoInvention(res);
  assert.equal(res.projectType.id, 'website');
  assert.equal(res.states.deadline.status, 'unclear');
  assert.equal(res.states.design.status, 'unclear');
});

// 4. Email with subject, greeting, signature
test('Case 4: Email cleanup ignores subject, greeting, signature', () => {
  const email = [
    'Subject: Website for Clinic',
    'Hi Team,',
    'We need a website with Home, About, Contact pages.',
    'Thanks & Regards,',
    'Dr. Verma',
    'Budget: flexible? No, Sent from my iPhone',
  ].join('\n');
  const res = analyzeMessage(email);
  assertNoInvention(res);
  assert.equal(res.states.pages.status, 'confirmed');
  assert.ok(!res.cleanedText.includes('Subject:'));
  assert.ok(!res.cleanedText.includes('Dr. Verma'));
});

// 5. Logo request -> project type logo, no website pages question
test('Case 5: Logo request skips website pages', () => {
  const res = analyzeMessage('Need a logo for my cafe.');
  assertNoInvention(res);
  assert.equal(res.projectType.id, 'logo');
  const qs = pickQuestions(res.activeSlots, res.states).map((q) => q.id);
  assert.ok(!qs.includes('pages'));
});

// 6. Very detailed message -> high score, few questions
test('Case 6: Detailed message gives high score and fewer questions', () => {
  const msg =
    'Need a website with Home, About, Contact, Menu pages, contact form and online ordering. I will send photos. Budget Rs 25,000. Deadline 15 Dec. Done after client approves. I have a domain.';
  const res = analyzeMessage(msg);
  assertNoInvention(res);
  const score = clarity(res.activeSlots, res.states);
  assert.ok(score >= 75, `Expected score >= 75, got ${score}`);
  assert.equal(trafficLight(score), 'green');
  const qs = pickQuestions(res.activeSlots, res.states);
  assert.ok(qs.length <= 2);
});

// 7. Only "hi" -> no crash, all missing, question list returned
test('Case 7: Minimal "hi" message does not crash', () => {
  const res = analyzeMessage('hi');
  assertNoInvention(res);
  assert.equal(res.projectType.id, 'general');
  const qs = pickQuestions(res.activeSlots, res.states);
  assert.ok(qs.length > 0);
  assert.equal(clarity(res.activeSlots, res.states), 0);
});

// 8. Spelling mistakes (pages, depplyment) -> stays missing, not falsely confirmed
test('Case 8: Spelling mistakes stay missing', () => {
  const res = analyzeMessage('Need website with pages and depplyment');
  assertNoInvention(res);
  assert.equal(res.states.pages.status, 'missing');
  assert.equal(res.states.definition_of_done.status, 'missing');
});

// 9. Adding extra feature to confirmed item -> becomes assumption
test('Case 9: Quote-lock flags unsupported edit as assumption', () => {
  const original = 'contact form';
  const quote = 'contact form';
  assert.equal(stillSupported(original, 'contact form', quote), true);
  assert.equal(stillSupported(original, 'contact form and payment gateway', quote), false);
});

// 10. Reply without [BR:...] code line -> no crash, clean message
test('Case 10: Reply without [BR:...] code line handled gracefully', () => {
  const res = analyzeMessage('Build a website');
  const merge = mergeReplyIntoBrief(res.items, 'Yes ok call me tomorrow');
  assert.equal(merge.isFallback, true);
  assert.ok(merge.error && merge.error.length > 0);
});

// Bonus: End-to-end client loop (link -> form -> follow-ups -> reply -> merge -> deliverables)
test('E2E: Link decode, follow-ups, reply build & merge into deliverables', () => {
  const parsedHash = readLink('#form=deadline,features,budget&lang=hi&to=919876543210');
  assert.equal(parsedHash.isForm, true);
  assert.deepEqual(parsedHash.ids, ['deadline', 'features', 'budget']);
  assert.equal(parsedHash.lang, 'hi');

  const followUps = getActiveFollowUps({ features: ['payment'], budget: 'low' });
  assert.deepEqual(followUps, ['payMethods', 'mustHave']);

  const replyText = buildClientReplyText({
    ids: ['deadline', 'features', 'budget'],
    answers: { deadline: '2_4w', features: ['payment', 'contact_form'], budget: 'low' },
    followUps: { payMethods: ['upi', 'cod'], mustHave: 'launch_fast' },
    extra: 'Need dark theme too',
    lang: 'hi',
  });

  const base = analyzeMessage('Build a website');
  const merged = mergeReplyIntoBrief(base.items, replyText);
  assert.equal(merged.error, null);
  assert.equal(merged.extraRequests[0], 'Need dark theme too');

  const statesMap = Object.fromEntries(merged.items.map((it) => [it.id, it]));
  assert.equal(statesMap.deadline.status, 'confirmed');
  assert.equal(statesMap.deadline.source, 'client');

  const deliv = buildDeliverables(merged.items, merged.followUpDetails, merged.extraRequests);
  assert.ok(deliv.confirmedDeliverables.length >= 3);
  assert.equal(deliv.extraApprovals.length, 1);
});

// AI Guardrail: blocks hallucinated quotes and keeps verified quotes
test('AI Guardrail: Downgrades unverified AI quotes, keeps verbatim ones', () => {
  const msg = 'Build a bakery website with online payments by 29th dec';
  const aiMock = {
    projectType: 'website',
    slots: {
      deadline: { status: 'confirmed', value: '29th Dec', quote: '29th dec' },
      budget: { status: 'confirmed', value: '₹15,000', quote: '₹15,000' }, // hallucinated!
    },
  };
  const verified = verifyAndBuildAnalysis(msg, aiMock);
  assert.equal(verified.states.deadline.status, 'confirmed');
  assert.equal(verified.states.budget.status, 'unclear');
  assert.equal(verified.states.budget.quote, null);
});

console.log(`\nAll ${passed} test suites passed!`);
