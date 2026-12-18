import assert from 'node:assert/strict';
import { analyzeMessage } from '../src/engine/analyze.js';
import { verifyAndBuildAnalysis, analyzeWithAI } from '../src/engine/aiAnalyze.js';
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
let failed = 0;
let chain = Promise.resolve();
function test(name, fn) {
  // Runs tests one after another; supports sync and async test bodies
  chain = chain.then(async () => {
    try {
      await fn();
      console.log(`✓ ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ ${name}`);
      console.error(err);
      failed++;
      process.exitCode = 1;
    }
  });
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

// --- Round 2 additions -------------------------------------------------

test('Project type is confirmed with an exact quote', () => {
  const res = analyzeMessage('Build a modern website quickly.');
  assert.equal(res.projectType.quote, 'website');
  assert.ok(quoteExists(res.originalText, res.projectType.quote));
  assert.equal(analyzeMessage('hi').projectType.quote, null);
});

test('"web app" is a website project, not a mobile app', () => {
  assert.equal(analyzeMessage('Need a web app for my gym').projectType.id, 'website');
  assert.equal(analyzeMessage('Need an android app').projectType.id, 'app');
});

test('Features collect every mentioned feature, each with its own quote', () => {
  const res = analyzeMessage('Website with contact form, online ordering and a blog');
  assertNoInvention(res);
  const f = res.states.features;
  assert.equal(f.status, 'confirmed');
  assert.deepEqual(f.quotes, ['contact form', 'online ordering', 'blog']);
  for (const q of f.quotes) assert.ok(quoteExists(res.originalText, q));
});

test('Copied brief contains original request, all sections and the questions', async () => {
  const { formatBrief } = await import('../src/engine/format.js');
  const { buildQuestionList } = await import('../src/engine/questions.js');
  const res = analyzeMessage('Build a modern website quickly.');
  const picked = pickQuestions(res.activeSlots, res.states, 10);
  const questions = buildQuestionList(picked, 'en');
  const text = formatBrief({
    projectType: res.projectType,
    originalText: res.originalText,
    score: 0,
    light: 'red',
    items: res.items,
    deliverables: buildDeliverables(res.items),
    questions,
  });
  for (const part of [
    '> Build a modern website quickly.',
    'CONFIRMED REQUIREMENTS',
    'UNCLEAR WORDING',
    'MISSING DECISIONS',
    'DELIVERABLES CHECKLIST',
    'QUESTIONS FOR THE CLIENT',
    'You mentioned "quickly"',
  ]) {
    assert.ok(text.includes(part), `missing: ${part}`);
  }
  // Nothing unconfirmed is listed as confirmed
  const confirmedBlock = text.split('--- UNCLEAR WORDING ---')[0];
  assert.ok(!confirmedBlock.includes('Pages:'));
});

test('Assumptions are labelled, never shown as confirmed', async () => {
  const { formatBrief } = await import('../src/engine/format.js');
  const res = analyzeMessage('Build a website');
  const items = res.items.map((it) =>
    it.id === 'pages' ? { ...it, value: '5 pages', status: 'assumption' } : it
  );
  const text = formatBrief({
    projectType: res.projectType,
    originalText: res.originalText,
    score: 0,
    light: 'red',
    items,
    deliverables: buildDeliverables(items),
  });
  assert.ok(text.includes('Pages: 5 pages (ASSUMPTION, needs client confirmation)'));
  assert.ok(!text.split('--- ASSUMPTIONS')[0].includes('5 pages'));
});

test('Client link carries vague quotes and still decodes old links', () => {
  const r = readLink('#form=deadline%2Cdesign&lang=en&to=91&q=%7B%22deadline%22%3A%22quickly%22%7D');
  assert.deepEqual(r.ids, ['deadline', 'design']);
  assert.equal(r.quotes.deadline, 'quickly');
  assert.deepEqual(readLink('#form=deadline&lang=en&q=not-json').quotes, {});
});

test('Merged client answer replaces the vague quote as evidence', () => {
  const base = analyzeMessage('Build a modern website quickly.');
  const merged = mergeReplyIntoBrief(base.items, 'Deadline: 2 to 4 weeks\n[BR:deadline=2_4w]');
  const d = merged.items.find((i) => i.id === 'deadline');
  assert.equal(d.status, 'confirmed');
  assert.equal(d.bucket, 'confirmed');
  assert.equal(d.source, 'client');
  assert.equal(d.value, '2 to 4 weeks');
});


// --- Realistic message corpus (English, Hinglish, email, typos) -------
const C = [
 ['i want my webpage to be built till within 2 hours my budget is 10rupess','website',{deadline:'confirmed',budget:'confirmed'}],
 ['Need a website for my gym by end of month, budget around 20k','website',{deadline:'confirmed',budget:'confirmed'}],
 ['need site asap, 4-5 pages, budget 15000','website',{deadline:'unclear',pages:'confirmed',budget:'confirmed'}],
 ['Website chahiye kal tak, 10 hazar budget hai','website',{deadline:'confirmed',budget:'confirmed'}],
 ['Mujhe ek website banwani hai Diwali se pehle, photos main dunga','website',{deadline:'confirmed',content:'confirmed'}],
 ['Can you make a landing page for my course? Need it this weekend. $200','website',{deadline:'confirmed',budget:'confirmed',pages:'confirmed'}],
 ['Need an e-commerce store with payment gateway, login and cart. 1.5 lakh budget. 2 months.','website',{features:'confirmed',budget:'confirmed',deadline:'confirmed'}],
 ['Build me a one-page portfolio site in blue and white theme by 15th Jan','website',{pages:'confirmed',design:'confirmed',deadline:'confirmed'}],
 ['Need website like Amazon in 3 days','website',{design:'unclear',deadline:'confirmed'}],
 ['We need a web app for our clinic with appointment booking and admin panel','website',{features:'confirmed'}],
 ['Need an android app for food delivery with OTP login and UPI payments within 6 weeks','app',{features:'confirmed',deadline:'confirmed'}],
 ['Logo for my bakery, minimalist, Rs 3000, by Friday','logo',{design:'confirmed',budget:'confirmed',deadline:'confirmed'}],
 ['Need 10 instagram posts for my cafe every month, budget 5k','social',{quantity:'confirmed',budget:'confirmed'}],
 ['Edit my youtube video, 12 minutes long, by tomorrow, footage is ready','video',{quantity:'confirmed',deadline:'confirmed',content:'confirmed'}],
 ['Write 5 blog posts of 1000 words each on fitness, Rs 500 per post','writing',{quantity:'confirmed',budget:'confirmed'}],
 ['Need some instagram reels for my brand, quickly','social',{quantity:'unclear',deadline:'unclear'}],
 ['Need a website. Deadline: 20/12/2026. I have a domain on GoDaddy.','website',{deadline:'confirmed',domain:'confirmed'}],
 ['Site needed for my shop, my domain is sharmasweets.in','website',{domain:'confirmed'}],
 ['Contact me at ravi@gmail.com for a website','website',{domain:'missing'}],
 ['need a website, done when it is live on my domain','website',{definition_of_done:'confirmed'}],
 ['Website with home, about and contact pages','website',{pages:'confirmed'}],
 ['Need website with Home / Services / Contact','website',{pages:'confirmed'}],
 ['I\'ll send the photos and text for the website next week','website',{content:'confirmed',deadline:'confirmed'}],
 ['Text aap likho, website 2 hafte mein chahiye','website',{content:'confirmed',deadline:'confirmed'}],
 ['Need a website, cheap, simple sa','website',{budget:'unclear',design:'unclear'}],
 ['need website by Dec 20th','website',{deadline:'confirmed'}],
 ['need website by 20th December','website',{deadline:'confirmed'}],
 ['Need a website within a week','website',{deadline:'confirmed'}],
 ['website chahiye ek hafte mein','website',{deadline:'confirmed'}],
 ['want 4k video edited, 3 minutes','video',{budget:'missing',quantity:'confirmed'}],
 ['hi','general',{}],
 ['Need my website built','website',{deadline:'missing',budget:'missing'}],
 ['Need a website for my salon. Pages: Home, Services, Gallery, Contact. Online booking. Budget ₹25,000. Launch on 1 Feb. I will send photos.','website',{pages:'confirmed',features:'confirmed',budget:'confirmed',deadline:'confirmed',content:'confirmed'}],
 ['App chahiye jaise Swiggy, jaldi','app',{design:'unclear',deadline:'unclear'}],
 ['Need a business card and logo design, dark theme','logo',{design:'confirmed'}],
 ['Need a website with whatsapp chat button and google maps','website',{features:'confirmed'}],
 ['redesign my wordpress site, budget negotiable','website',{budget:'unclear'}],
 ['need website, payment 50% advance','website',{budget:'missing'}],
 ['Need website for my restaurant with menu page and online orders before New Year','website',{pages:'confirmed',features:'confirmed',deadline:'confirmed'}],
 ['make a website for me in next 10 days','website',{deadline:'confirmed'}],
 ['Need website, 24 hours support needed','website',{}],
];
test(`Corpus: ${C.length} realistic client messages are detected correctly`, () => {
  const problems = [];
  for (const [msg, type, exp] of C) {
    const r = analyzeMessage(msg);
    assertNoInvention(r);
    if (r.projectType.id !== type) problems.push(`${msg} -> type ${r.projectType.id}`);
    for (const [k, v] of Object.entries(exp)) {
      if (r.states[k]?.status !== v) problems.push(`${msg} -> ${k} ${r.states[k]?.status}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('Risk flags: very short deadline and very low budget', async () => {
  const { findRisks } = await import('../src/engine/risks.js');
  const r = analyzeMessage('i want my webpage to be built till within 2 hours my budget is 10rupess');
  const ids = findRisks(r.projectType, r.items).map((x) => x.id);
  assert.deepEqual(ids, ['deadline', 'budget']);
  const ok = analyzeMessage('Website by 20 Dec, budget 25k');
  assert.deepEqual(findRisks(ok.projectType, ok.items), []);
  const big = analyzeMessage('Need website like Amazon in 3 days');
  assert.ok(findRisks(big.projectType, big.items).some((x) => x.id === 'scope'));
});

test('AI Guardrail: Downgrades unverified AI quotes, keeps verbatim ones and sets bucket/projectType quote', () => {
  const msg = 'Build a bakery website with online payments by 29th dec';
  const aiMock = {
    projectType: 'website',
    slots: {
      deadline: { status: 'confirmed', value: '29th Dec', quote: '29th dec' },
      budget: { status: 'confirmed', value: '₹15,000', quote: '₹15,000' },
    },
  };
  const verified = verifyAndBuildAnalysis(msg, aiMock);
  assert.equal(verified.projectType.quote, 'website');
  assert.equal(verified.states.deadline.status, 'confirmed');
  assert.equal(verified.states.deadline.bucket, 'confirmed');
  assert.equal(verified.states.budget.status, 'unclear');
  assert.equal(verified.states.budget.bucket, 'unclear');
  assert.equal(verified.states.budget.quote, null);
});

test('Quote-lock allows harmless date formatting while blocking added scope', () => {
  assert.equal(stillSupported('29th dec', '29 December', '29th dec'), true);
  assert.equal(stillSupported('29th dec', '29 December plus 5 revisions', '29th dec'), false);
});

test('Client link preserves custom edited question prompts', async () => {
  const { makeLink } = await import('../src/engine/link.js');
  const url = makeLink(['deadline', 'budget'], 'en', '919876543210', {}, { deadline: 'Exact launch date?' });
  const hash = '#' + url.split('#')[1];
  const decoded = readLink(hash);
  assert.equal(decoded.customPrompts.deadline, 'Exact launch date?');
});

test('Natural WhatsApp reply without [BR:...] updates unresolved slots when allowNatural is true', () => {
  const base = analyzeMessage('Build a website');
  const merged = mergeReplyIntoBrief(
    base.items,
    'Home, About, Contact pages chahiye aur budget Rs 15,000 hai',
    { allowNatural: true }
  );
  assert.equal(merged.error, null);
  assert.equal(merged.naturalMatched, 2);
  const byId = Object.fromEntries(merged.items.map((i) => [i.id, i]));
  assert.equal(byId.pages.status, 'confirmed');
  assert.equal(byId.pages.bucket, 'confirmed');
  assert.equal(byId.pages.source, 'client');
  assert.equal(byId.budget.status, 'confirmed');
});

test('AI customQuestions, mergeAIExtractedReply, and formatClientScope work together', async () => {
  const { mergeAIExtractedReply } = await import('../src/engine/reply.js');
  const { formatClientScope } = await import('../src/engine/format.js');

  const msg = 'Build a bakery website with online payments by 29th dec';
  const aiMock = {
    projectType: 'website',
    slots: {
      deadline: { status: 'confirmed', value: '29th Dec', quote: '29th dec' },
    },
    customQuestions: [
      { label: 'Delivery', question: 'Do you need delivery slot selection?', options: ['Yes', 'Pickup only'] },
    ],
  };
  const verified = verifyAndBuildAnalysis(msg, aiMock);
  assert.equal(verified.customQuestions.length, 1);
  assert.equal(verified.customQuestions[0].isAI, true);

  const replyText = 'Budget pandrah hazar (Rs 15,000) aur pages Home, Menu, Contact';
  const aiReplyMock = verifyAndBuildAnalysis(replyText, {
    projectType: 'website',
    slots: {
      budget: { status: 'confirmed', value: 'Rs 15,000', quote: 'Rs 15,000' },
      pages: { status: 'confirmed', value: 'Home, Menu, Contact', quote: 'Home, Menu, Contact' },
      domain: { status: 'confirmed', value: 'GoDaddy', quote: 'GoDaddy' }, // hallucinated!
    },
  });
  const merged = mergeAIExtractedReply(verified.items, replyText, aiReplyMock);
  assert.equal(merged.matchedCount, 2);

  const scopeText = formatClientScope({
    projectType: verified.projectType,
    items: merged.items,
    deliverables: buildDeliverables(merged.items),
  });
  assert.ok(scopeText.includes('Confirmed:'));
  assert.ok(scopeText.includes('✓ Budget: Rs 15,000'));
  assert.ok(scopeText.includes('To be confirmed:'));
  assert.ok(!scopeText.includes('GoDaddy'));
});

test('Draft dates, optional design and file formats survive both extraction paths', () => {
  const text = 'Design a logo. I need 2 concepts, SVG and PNG files. Maybe add a mascot. First draft by 18 December 2026.';
  const ai = verifyAndBuildAnalysis(text, {projectType: 'logo', slots: {
    deadline: {status:'confirmed',quote:'18 December 2026'},
    design: {status:'confirmed',quote:'mascot'}
  }});
  for (const res of [analyzeMessage(text),ai]) {
    assert.equal(res.states.deadline.status,'missing');
    assert.equal(res.states.draft_due.quote,'First draft by 18 December 2026');
    assert.equal(res.states.design.status,'unclear');
    assert.equal(res.states.counts.value,'2 concepts');
    assert.deepEqual(res.states.formats.quotes,['SVG','PNG']);
    assert.ok(buildDeliverables(res.items).confirmedDeliverables.some(d=>d.text.includes('SVG, PNG')));
  }
});

test('Final date and first milestone can coexist', () => {
  const {states} = analyzeMessage('Logo first draft by Friday, final by 24 December 2026.');
  assert.equal(states.deadline.value,'24 December 2026');
  assert.equal(states.draft_due.value,'first draft by Friday');
});

test('Partial photo ownership leaves a client question and preserves page names', () => {
  const res = analyzeMessage('Website. 3 pages: Home, Menu and Contact. We will provide the photos.');
  assert.equal(res.states.content.label,'Photos');
  assert.equal(res.states.remaining_assets.status,'missing');
  assert.ok(pickQuestions(res.activeSlots,res.states,10).some(q=>q.id==='remaining_assets'));
  assert.ok(res.states.pages.value.includes('Menu'));
});

test('Duplicate hosting prompt does not displace a unique question', () => {
  const res = verifyAndBuildAnalysis('Website', {projectType:'website',slots:{},customQuestions:[
    {question:'Who handles hosting?'},{question:'Do you own the domain?'},{question:'Which cities do you serve?'}
  ]});
  assert.deepEqual(res.customQuestions.map(q=>q.text),['Which cities do you serve?']);
});

test('English and Hinglish exclusions keep their polarity', () => {
  for (const phrase of ['No online payments','online payment nahi chahiye']) {
    const text = 'Website with WhatsApp booking. '+phrase+'.';
    for (const res of [analyzeMessage(text),verifyAndBuildAnalysis(text,{projectType:'website',slots:{}})])
      assert.deepEqual(res.states.features.quotes,['WhatsApp booking',phrase]);
  }
});

test('Explicit counts retained, optional or excluded items skipped', () => {
  const res = analyzeMessage('Logo. Need 2 SVG and 3 PNG files. No PDF. Maybe two posters.');
  assert.equal(res.states.formats.value,'2 SVG, 3 PNG');
  assert.equal(res.states.counts,undefined);
});

test('Context-aware risk thresholds scale by project type and features', async () => {
  const { findRisks } = await import('../src/engine/risks.js');
  const appShort = analyzeMessage('Build an Android app in 3 days');
  assert.ok(findRisks(appShort.projectType, appShort.items).some((x) => x.id === 'deadline'));

  const ecomCheap = analyzeMessage('Website with UPI payment and login, budget Rs 4000');
  assert.ok(findRisks(ecomCheap.projectType, ecomCheap.items).some((x) => x.id === 'budget'));

  const simpleLogo = analyzeMessage('Minimalist logo, Rs 1500, 3 days');
  assert.deepEqual(findRisks(simpleLogo.projectType, simpleLogo.items), []);
});

test('AI customQuestions round-trip through ClientForm link and reply merge', async () => {
  const { makeLink } = await import('../src/engine/link.js');
  const aiQs = [{ id: 'ai_q_1', label: 'Delivery', text: 'Need delivery slots?', options: ['Yes', 'Pickup only'] }];
  const url = makeLink(['deadline'], 'en', '919876543210', {}, {}, aiQs);
  const hash = '#' + url.split('#')[1];
  const decoded = readLink(hash);
  assert.equal(decoded.aiQuestions.length, 1);
  assert.equal(decoded.aiQuestions[0].label, 'Delivery');

  const replyText = buildClientReplyText({
    ids: ['deadline'],
    answers: { deadline: '2_4w' },
    aiQuestions: decoded.aiQuestions,
    aiAnswers: { ai_q_1: 'Pickup only' },
    lang: 'en',
  });
  const base = analyzeMessage('Build a website');
  const merged = mergeReplyIntoBrief(base.items, replyText, { aiQuestions: decoded.aiQuestions });
  assert.equal(merged.followUpDetails.length, 1);
  assert.equal(merged.followUpDetails[0].label, 'Delivery');
  assert.equal(merged.followUpDetails[0].value, 'Pickup only');
  const deliv = buildDeliverables(merged.items, merged.followUpDetails, merged.extraRequests);
  assert.ok(deliv.confirmedDeliverables.some((d) => d.text === 'Delivery: Pickup only'));
});

test('Round 3 Promise 1: api/reply POST and GET round-trip (auto-reply relay)', async () => {
  const { default: replyHandler } = await import('../api/reply.js');
  const mockRes = () => {
    const out = { statusCode: 200, body: null, headers: {} };
    return {
      out,
      setHeader(k, v) {
        out.headers[k] = v;
      },
      status(code) {
        out.statusCode = code;
        return {
          json(obj) {
            out.body = obj;
          },
        };
      },
    };
  };

  const rid = `br_test_${Date.now()}`;
  const sampleReply = 'Deadline: 2 to 4 weeks\n[BR:deadline=2_4w]';

  const rEmptyGet = mockRes();
  await replyHandler({ method: 'GET', query: { rid } }, rEmptyGet);
  assert.equal(rEmptyGet.out.statusCode, 200);
  assert.equal(rEmptyGet.out.body.found, false);

  const rPost = mockRes();
  await replyHandler({ method: 'POST', body: { rid, replyText: sampleReply } }, rPost);
  assert.equal(rPost.out.statusCode, 200);
  assert.equal(rPost.out.body.ok, true);

  const rGet = mockRes();
  await replyHandler({ method: 'GET', query: { rid } }, rGet);
  assert.equal(rGet.out.statusCode, 200);
  assert.equal(rGet.out.body.found, true);
  assert.equal(rGet.out.body.replyText, sampleReply);

  const rBad = mockRes();
  await replyHandler({ method: 'POST', body: { rid: 'x', replyText: 'hi' } }, rBad);
  assert.equal(rBad.out.statusCode, 400);
});

test('Round 3 Promise 2: Trilingual AI customQuestions encode/decode & Hindi reply merge', async () => {
  const { makeLink } = await import('../src/engine/link.js');
  const verified = verifyAndBuildAnalysis('Build a bakery website', {
    projectType: 'website',
    slots: {},
    customQuestions: [
      {
        label: { en: 'Delivery radius', hi: 'डिलीवरी क्षेत्र', hing: 'Delivery area' },
        question: {
          en: 'Where will you deliver orders?',
          hi: 'आप ऑर्डर कहाँ डिलीवर करेंगे?',
          hing: 'Aap orders kahan deliver karoge?',
        },
        options: [
          { en: 'Same city only', hi: 'सिर्फ इसी शहर में', hing: 'Sirf same city' },
          { en: 'Pickup only', hi: 'सिर्फ पिकअप', hing: 'Sirf pickup' },
        ],
      },
    ],
  });

  assert.equal(verified.customQuestions.length, 1);
  assert.equal(verified.customQuestions[0].textMap.hi, 'आप ऑर्डर कहाँ डिलीवर करेंगे?');

  const url = makeLink(['deadline'], 'hi', '919876543210', {}, {}, verified.customQuestions, 'br_hi_1');
  const decoded = readLink('#' + url.split('#')[1]);
  assert.equal(decoded.lang, 'hi');
  assert.equal(decoded.rid, 'br_hi_1');
  assert.equal(decoded.aiQuestions[0].textMap.hi, 'आप ऑर्डर कहाँ डिलीवर करेंगे?');
  assert.equal(decoded.aiQuestions[0].optionsMap[1].hing, 'Sirf pickup');

  // Even if Hindi label/option was passed, [BR:...] encodes English canonical answer
  const replyText = buildClientReplyText({
    ids: ['deadline'],
    answers: { deadline: '2_4w' },
    aiQuestions: decoded.aiQuestions,
    aiAnswers: { ai_q_1: 'सिर्फ पिकअप' },
    lang: 'hi',
  });
  assert.ok(replyText.includes('डिलीवरी क्षेत्र: सिर्फ पिकअप'));
  assert.ok(replyText.includes('ai_q_1=Pickup only'));

  const base = analyzeMessage('Build a bakery website');
  const merged = mergeReplyIntoBrief(base.items, replyText, { aiQuestions: decoded.aiQuestions });
  assert.equal(merged.followUpDetails[0].value, 'Pickup only');
});

test('Round 3 Promise 3: analyzeWithAI aborts cleanly with clear slow error', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = (_url, opts = {}) =>
    new Promise((_, reject) => {
      if (opts.signal) {
        opts.signal.addEventListener('abort', () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        });
      }
    });
  try {
    await assert.rejects(
      () => analyzeWithAI('Build a website quickly', { timeoutMs: 35 }),
      /Smart AI was too slow/
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Auth API: signup, duplicate guard, signin, wrong password, and token verify', async () => {
  const { default: authHandler } = await import('../api/auth.js');
  const mockRes = () => {
    const out = { statusCode: 200, body: null, headers: {} };
    return {
      out,
      setHeader(k, v) {
        out.headers[k] = v;
      },
      status(code) {
        out.statusCode = code;
        return {
          json(obj) {
            out.body = obj;
          },
        };
      },
    };
  };

  const testEmail = `freelancer_${Date.now()}@example.com`;

  const rSignup = mockRes();
  await authHandler(
    { method: 'POST', body: { action: 'signup', name: 'Gnanesh', email: testEmail, password: 'secret123' } },
    rSignup
  );
  assert.equal(rSignup.out.statusCode, 201);
  assert.equal(rSignup.out.body.user.email, testEmail);
  assert.ok(rSignup.out.body.token);

  const rDup = mockRes();
  await authHandler(
    { method: 'POST', body: { action: 'signup', name: 'Gnanesh', email: testEmail, password: 'secret123' } },
    rDup
  );
  assert.equal(rDup.out.statusCode, 409);

  const rBadPw = mockRes();
  await authHandler(
    { method: 'POST', body: { action: 'signin', email: testEmail, password: 'wrong' } },
    rBadPw
  );
  assert.equal(rBadPw.out.statusCode, 401);

  const rMissing = mockRes();
  await authHandler(
    { method: 'POST', body: { action: 'signin', email: 'nobody@example.com', password: 'secret123' } },
    rMissing
  );
  assert.equal(rMissing.out.statusCode, 404);

  const rSignin = mockRes();
  await authHandler(
    { method: 'POST', body: { action: 'signin', email: testEmail, password: 'secret123' } },
    rSignin
  );
  assert.equal(rSignin.out.statusCode, 200);
  assert.equal(rSignin.out.body.user.name, 'Gnanesh');

  const rVerify = mockRes();
  await authHandler(
    { method: 'POST', body: { action: 'verify', token: rSignin.out.body.token } },
    rVerify
  );
  assert.equal(rVerify.out.statusCode, 200);
  assert.equal(rVerify.out.body.valid, true);
  assert.equal(rVerify.out.body.user.email, testEmail);

  const rTampered = mockRes();
  await authHandler(
    { method: 'POST', body: { action: 'verify', token: `${rSignin.out.body.token}x` } },
    rTampered
  );
  assert.equal(rTampered.out.statusCode, 401);
  assert.equal(rTampered.out.body.valid, false);
});

test('Client auth validation, storage key isolation, and offline session flow', async () => {
  const authMod = await import('../src/engine/auth.js');
  assert.equal(authMod.validateSignUp({ name: 'A', email: 'x@y.com', password: '123456', confirmPassword: '123456' }).ok, false);
  assert.equal(authMod.validateSignUp({ name: 'Gnanesh', email: 'g@studio.com', password: 'password', confirmPassword: 'mismatch' }).ok, false);
  assert.equal(authMod.validateSignIn({ email: 'bad', password: '123' }).ok, false);

  assert.equal(authMod.getProjectsStorageKey(null).projectsKey, 'briefready-projects:v1');
  assert.equal(authMod.getProjectsStorageKey({ id: 'guest', isGuest: true }).projectsKey, 'briefready-projects:v1');
  assert.equal(authMod.getProjectsStorageKey({ id: 'u_abc', isGuest: false }).projectsKey, 'briefready-projects:u_abc');

  const origStorage = globalThis.localStorage;
  const origFetch = globalThis.fetch;
  const storeMap = new Map();
  globalThis.localStorage = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: (k) => storeMap.delete(k),
  };
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  try {
    const s1 = await authMod.signUp({
      name: 'Sanskriti',
      email: 'sanskriti@studio.com',
      password: 'password123',
      confirmPassword: 'password123',
    });
    assert.equal(s1.user.name, 'Sanskriti');
    assert.equal(authMod.getCurrentSession().user.email, 'sanskriti@studio.com');

    authMod.signOut();
    assert.equal(authMod.getCurrentSession(), null);

    const guestSess = authMod.continueAsGuest();
    assert.equal(guestSess.isGuest, true);
    assert.equal(authMod.getCurrentSession(), null);

    await assert.rejects(
      () => authMod.signIn({ email: 'sanskriti@studio.com', password: 'wrong' }),
      /Incorrect email or password/
    );

    const s2 = await authMod.signIn({ email: 'sanskriti@studio.com', password: 'password123' });
    assert.equal(s2.user.name, 'Sanskriti');
  } finally {
    globalThis.localStorage = origStorage;
    globalThis.fetch = origFetch;
  }
});

test('Approval link round-trip encodes confirmed brief, checklist, and extra requests', async () => {
  const { makeApprovalLink } = await import('../src/engine/link.js');
  const url = makeApprovalLink({
    projectTypeLabel: 'Website',
    confirmedItems: [
      { label: 'Deadline', value: '2 weeks' },
      { label: 'Budget', value: 'Rs 2000' },
    ],
    checklist: ['Website', 'Pages: Home'],
    extras: [{ id: 'extra_1', text: 'background minimal colours' }],
    lang: 'hing',
    to: '919876543210',
    rid: 'br_appr_1',
  });
  const decoded = readLink('#' + url.split('#')[1]);
  assert.equal(decoded.isApproval, true);
  assert.equal(decoded.isForm, false);
  assert.equal(decoded.lang, 'hing');
  assert.equal(decoded.rid, 'br_appr_1');
  assert.equal(decoded.approvalPayload.projectTypeLabel, 'Website');
  assert.equal(decoded.approvalPayload.confirmedItems.length, 2);
  assert.equal(decoded.approvalPayload.extras[0].text, 'background minimal colours');
});

test('PDF generator produces valid PDF 1.4 with approval date, checklist, and Change after approval', async () => {
  const { buildBriefPdfBytes } = await import('../src/engine/pdf.js');
  const bytes = buildBriefPdfBytes({
    projectTypeLabel: 'Website',
    approvedDate: '17 Dec 2026',
    score: 90,
    confirmedItems: [
      { label: 'Deadline', value: '2 weeks' },
      { label: 'Budget', value: '₹2,000' },
    ],
    checklist: [{ text: 'Pages: Home', done: true }],
    extraItems: [{ text: 'background minimal colours', decision: 'approved' }],
    postApprovalChanges: [{ text: 'blog page bhi chahiye', dateLabel: '17 Dec 2026' }],
  });
  const pdfText = new TextDecoder().decode(bytes);
  assert.ok(pdfText.startsWith('%PDF-1.4'));
  assert.ok(pdfText.includes('%%EOF'));
  assert.ok(pdfText.includes('Approved on 17 Dec 2026'));
  assert.ok(pdfText.includes('Deadline: 2 weeks'));
  assert.ok(pdfText.includes('Rs. 2,000'));
  assert.ok(pdfText.includes('background minimal colours'));
  assert.ok(pdfText.includes('Approved by client'));
  assert.ok(pdfText.includes('blog page bhi chahiye'));
});

test('Cloud briefs API (/api/briefs) authenticates token and isolates briefs per user', async () => {
  const { default: authHandler } = await import('../api/auth.js');
  const { default: briefsHandler } = await import('../api/briefs.js');
  const mockRes = () => {
    const out = { statusCode: 200, body: null, headers: {} };
    return {
      out,
      setHeader(k, v) {
        out.headers[k] = v;
      },
      status(code) {
        out.statusCode = code;
        return {
          json(obj) {
            out.body = obj;
          },
        };
      },
    };
  };

  const rUnauth = mockRes();
  await briefsHandler({ method: 'GET', headers: {} }, rUnauth);
  assert.equal(rUnauth.out.statusCode, 401);

  const email = `briefs_${Date.now()}@example.com`;
  const rSignup = mockRes();
  await authHandler(
    { method: 'POST', body: { action: 'signup', name: 'Tamanna', email, password: 'password123' } },
    rSignup
  );
  const token = rSignup.out.body.token;

  const rSave = mockRes();
  await briefsHandler(
    {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: { activeId: 'b1', list: [{ id: 'b1', title: 'Bakery site', score: 80 }] },
    },
    rSave
  );
  assert.equal(rSave.out.statusCode, 200);
  assert.equal(rSave.out.body.ok, true);

  const rGet = mockRes();
  await briefsHandler(
    { method: 'GET', headers: { authorization: `Bearer ${token}` } },
    rGet
  );
  assert.equal(rGet.out.statusCode, 200);
  assert.equal(rGet.out.body.activeId, 'b1');
  assert.equal(rGet.out.body.list[0].title, 'Bakery site');
});

await chain;
console.log(failed ? `\n${failed} failed, ${passed} passed.` : `\nAll ${passed} test suites passed!`);
