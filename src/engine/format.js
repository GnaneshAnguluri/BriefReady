// Formats the full brief for copying (plain text) or downloading (Markdown).
import { UNCLEAR_HINTS, MISSING_HINTS, VERDICT } from '../data/hints.js';

const q = (s) => `"${s}"`;

export function evidenceText(item) {
  if (item.source === 'client') return `client's reply: ${item.value}`;
  const quotes = item.quotes?.length ? item.quotes : item.quote ? [item.quote] : [];
  return quotes.length ? `client wrote ${quotes.map(q).join(', ')}` : '';
}

export function formatBrief({
  projectType,
  originalText,
  score,
  light,
  items,
  deliverables,
  questions = [],
  risks = [],
  extraDecisions = {},
  approval = null,
  markdown = false,
}) {
  const md = markdown;
  const H = (t) => (md ? `## ${t}` : `--- ${t.toUpperCase()} ---`);
  const bullet = md ? '-' : '•';
  const L = [];

  L.push(md ? `# Project brief: ${projectType.label}` : `PROJECT BRIEF: ${projectType.label.toUpperCase()}`);
  L.push(`Clarity: ${score}% (${VERDICT[light] || light})`);
  if (approval?.approvedDate) {
    L.push(`Status: Approved on ${approval.approvedDate} (Locked Scope)`);
  }

  // 1. Original request, quoted verbatim
  L.push('', H('Original request (quoted)'));
  const original = String(originalText || '').trim();
  if (original) {
    for (const line of original.split(/\r?\n/)) L.push(`> ${line}`);
  } else {
    L.push('(empty)');
  }

  // Risks to check
  if (risks.length) {
    L.push('', H('Check before agreeing'));
    for (const r of risks) L.push(`${bullet} ${r.text}`);
  }

  // 2. Confirmed requirements
  const confirmed = items.filter((it) => it.status === 'confirmed');
  L.push('', H('Confirmed requirements'));
  if (projectType.quote) {
    L.push(`${bullet} Project type: ${projectType.label} (client wrote ${q(projectType.quote)})`);
  }
  if (confirmed.length === 0 && !projectType.quote) L.push('None yet.');
  for (const it of confirmed) {
    const ev = evidenceText(it);
    L.push(`${bullet} ${it.label}: ${it.value}${ev ? ` (${ev})` : ''}`);
  }

  // 3. Unclear wording
  const unclear = items.filter((it) => it.status === 'unclear');
  if (unclear.length) {
    L.push('', H('Unclear wording'));
    for (const it of unclear) {
      L.push(`${bullet} ${it.label}: ${it.quote ? 'client wrote ' + q(it.quote) : 'Needs verification' }. ${UNCLEAR_HINTS[it.id] || it.value || ''}`.trim());
    }
  }

  // 4. Missing decisions
  const missing = items.filter((it) => it.status === 'missing');
  if (missing.length) {
    L.push('', H('Missing decisions'));
    for (const it of missing) {
      L.push(`${bullet} ${it.label}: ${MISSING_HINTS[it.id] || 'Not stated by the client.'}`);
    }
  }

  // 5. Assumptions (never presented as facts)
  const assumptions = items.filter((it) => it.status === 'assumption');
  if (assumptions.length) {
    L.push('', H('Assumptions (not confirmed by client)'));
    for (const it of assumptions) {
      L.push(`${bullet} ${it.label}: ${it.value} (ASSUMPTION, needs client confirmation)`);
    }
  }

  // 6. Deliverables checklist
  L.push('', H('Deliverables checklist'));
  const done = md ? '- [x]' : '[✓]';
  const open = md ? '- [ ]' : '[ ]';
  if (projectType.quote) L.push(`${done} ${projectType.label}`);
  for (const d of deliverables.confirmedDeliverables) L.push(`${done} ${d.text}`);
  for (const p of deliverables.pendingItems) {
    const tag = p.status === 'assumption' ? 'assumption, confirm with client' : 'To be confirmed';
    L.push(`${open} ${p.label} (${tag})`);
  }
  for (const e of deliverables.extraApprovals) {
    const dec = approval?.extraDecisions?.[e.id] || extraDecisions[e.id];
    const tag =
      dec === 'approved'
        ? 'approved'
        : dec === 'rejected'
          ? 'rejected'
          : 'outside original scope, needs approval';
    const box = dec === 'approved' ? done : open;
    L.push(`${box} EXTRA REQUEST: ${e.text} (${tag})`);
  }

  if (approval?.postApprovalChanges?.length > 0) {
    L.push('', H('Change after approval'));
    for (const ch of approval.postApprovalChanges) {
      L.push(`${bullet} ${ch.text} (Change after approval${ch.dateLabel ? ` - ${ch.dateLabel}` : ''})`);
    }
  }

  // 7. Questions for the client
  if (questions.length) {
    L.push('', H('Questions for the client'));
    questions.forEach((qu, i) => {
      L.push(`${i + 1}. ${qu.text}`);
      if (qu.options?.length) L.push(`   Options: ${qu.options.join(' · ')}`);
    });
  }

  return L.join('\n');
}

/** Short message the freelancer can paste into WhatsApp or email. */
export function formatQuestionsMessage(questions) {
  const L = ['Hi! Before I start, I need a few quick details:', ''];
  questions.forEach((qu, i) => {
    L.push(`${i + 1}. ${qu.text}`);
    if (qu.options?.length) L.push(`   (${qu.options.join(' · ')})`);
  });
  L.push('', 'Thanks!');
  return L.join('\n');
}

/** Short invite message containing the clickable tap-to-answer form link. */
export function formatFormInviteMessage(formUrl, count) {
  return `Hi! Please tap this 1-minute link to confirm ${count} quick project detail(s) (no login needed):\n\n${formUrl}`;
}

/** Clean, client-facing scope confirmation message (confirmed + To be confirmed). */
export function formatClientScope({ projectType, items, deliverables }) {
  const L = [`Hi! Here is a quick summary of what we have agreed so far for your ${projectType.label}:`, ''];

  const confirmed = items.filter((it) => it.status === 'confirmed');
  if (confirmed.length > 0 || projectType.quote) {
    L.push('Confirmed:');
    if (projectType.quote) L.push(`✓ Project: ${projectType.label}`);
    for (const it of confirmed) {
      L.push(`✓ ${it.label}: ${it.value}`);
    }
  } else {
    L.push('Confirmed: None yet.');
  }

  if (deliverables?.pendingItems?.length > 0) {
    L.push('', 'To be confirmed:');
    for (const p of deliverables.pendingItems) {
      if (p.status !== 'assumption') {
        L.push(`• ${p.label}`);
      }
    }
  }

  if (deliverables?.extraApprovals?.length > 0) {
    L.push('', 'Extra requests (pending approval):');
    for (const e of deliverables.extraApprovals) {
      L.push(`• ${e.text}`);
    }
  }

  L.push('', 'Please let me know if everything looks good!');
  return L.join('\n');
}
