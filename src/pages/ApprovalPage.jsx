import React, { useState } from 'react';
import { waUrl } from '../engine/reply.js';
import { copyText } from '../utils/clipboard.js';

const UI_TEXT = {
  en: {
    title: 'Final Brief Approval',
    sub: 'Review the agreed scope below and tap Approve to lock it with today’s date.',
    confirmedTitle: 'Confirmed Requirements',
    checklistTitle: 'Deliverables Checklist',
    extrasTitle: 'Extra Requests (Approve or Reject)',
    extrasHint: 'These were added as extra requests. Choose Approve or Reject for each.',
    approveOpt: 'Approve',
    rejectOpt: 'Reject',
    approveBtn: 'Approve & Lock Final Brief',
    sending: 'Sending approval straight to your freelancer...',
    sentRelay: 'Approved & sent automatically to your freelancer!',
    sentLocal: 'Approved and saved locally. Share on WhatsApp below if on another device.',
    lockedPrefix: 'Approved on',
    laterTitle: 'Need something new after approval?',
    laterHint: 'Your approved brief stays locked. Any new request will be logged separately as "Change after approval".',
    laterPlaceholder: 'e.g. Need a blog page too...',
    laterBtn: 'Send Change Request',
    laterSent: 'Sent as "Change after approval" — original locked brief stays unchanged.',
    laterLocal: 'Saved locally as "Change after approval". Share on WhatsApp below if on another device.',
    sendFailed: 'Delivery did not reach the server. Please use WhatsApp or Copy below as backup.',
    waBackup: 'Send Approval Receipt on WhatsApp',
    copyBtn: 'Copy Approval Summary',
    copied: 'Copied!',
  },
  hi: {
    title: 'फाइनल ब्रीफ मंज़ूरी',
    sub: 'नीचे दिए गए स्कोप को देखें और आज की तारीख के साथ लॉक करने के लिए Approve दबाएं।',
    confirmedTitle: 'पक्की की गई बातें (Confirmed)',
    checklistTitle: 'डिलिवरेबल्स चेकलिस्ट',
    extrasTitle: 'अतिरिक्त मांगें (Approve या Reject करें)',
    extrasHint: 'हर अतिरिक्त मांग के लिए अलग से Approve या Reject चुनें।',
    approveOpt: 'मंज़ूर (Approve)',
    rejectOpt: 'अस्वीकार (Reject)',
    approveBtn: 'Approve करें और ब्रीफ लॉक करें',
    sending: 'मंज़ूरी सीधे फ्रीलांसर को भेजी जा रही है...',
    sentRelay: 'ब्रीफ लॉक हो गया और फ्रीलांसर की स्क्रीन पर भेज दिया गया!',
    sentLocal: 'इस ब्राउज़र में सेव हो गया। दूसरे डिवाइस पर हों तो नीचे WhatsApp करें।',
    lockedPrefix: 'मंज़ूरी की तारीख:',
    laterTitle: 'लॉक के बाद कुछ नया जोड़ना है?',
    laterHint: 'पुराना लॉक किया गया ब्रीफ नहीं बदलेगा। नई मांग अलग से "Change after approval" में दिखेगी।',
    laterPlaceholder: 'जैसे: ब्लॉग पेज भी चाहिए...',
    laterBtn: 'नई मांग भेजें',
    laterSent: '"Change after approval" के रूप में भेज दिया गया — पुराना ब्रीफ सुरक्षित है।',
    laterLocal: 'इस ब्राउज़र में सेव हो गया। दूसरे डिवाइस पर हों तो नीचे WhatsApp करें।',
    sendFailed: 'सर्वर तक नहीं पहुँच सका। कृपया नीचे WhatsApp या कॉपी का उपयोग करें।',
    waBackup: 'WhatsApp पर रसीद भेजें',
    copyBtn: 'सारांश कॉपी करें',
    copied: 'कॉपी हो गया!',
  },
  hing: {
    title: 'Final Brief Approval',
    sub: 'Neeche diya gaya scope check karein aur aaj ki date ke saath lock karne ke liye Approve dabaein.',
    confirmedTitle: 'Confirmed Requirements',
    checklistTitle: 'Deliverables Checklist',
    extrasTitle: 'Extra Requests (Approve ya Reject karein)',
    extrasHint: 'Har extra request ke liye alag se Approve ya Reject select karein.',
    approveOpt: 'Approve',
    rejectOpt: 'Reject',
    approveBtn: 'Approve & Brief Lock Karein',
    sending: 'Approval seedha freelancer ko bheja ja raha hai...',
    sentRelay: 'Approved aur freelancer ki screen par auto-send ho gaya!',
    sentLocal: 'Is browser mein save ho gaya. Doosre device ke liye neeche WhatsApp karein.',
    lockedPrefix: 'Approved on',
    laterTitle: 'Approval ke baad kuch naya chahiye?',
    laterHint: 'Purana approved brief nahi badlega. Nayi request alag se "Change after approval" mein dikhegi.',
    laterPlaceholder: 'jaise: blog page bhi chahiye...',
    laterBtn: 'Change Request Bhejein',
    laterSent: '"Change after approval" ke roop mein bhej diya gaya — locked brief same rahega.',
    laterLocal: 'Is browser mein save ho gaya. Doosre device ke liye neeche WhatsApp karein.',
    sendFailed: 'Server tak nahi pahunch paya. Please neeche WhatsApp ya Copy use karein.',
    waBackup: 'WhatsApp par receipt bhejein',
    copyBtn: 'Summary Copy Karein',
    copied: 'Copy ho gaya!',
  },
};

export function formatShortDate(ts = Date.now()) {
  return new Date(ts).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const LABEL_MAP = {
  'Project Type': { hi: 'प्रोजेक्ट प्रकार', hing: 'Project type' },
  'Deadline': { hi: 'डेडलाइन', hing: 'Deadline' },
  'Draft Due': { hi: 'पहला ड्राफ्ट', hing: 'Pehla draft' },
  'Pages': { hi: 'पेज', hing: 'Pages' },
  'Features': { hi: 'फीचर्स', hing: 'Features' },
  'Content Owner': { hi: 'कंटेंट ज़िम्मेदारी', hing: 'Content owner' },
  'Photos': { hi: 'फ़ोटो', hing: 'Photos' },
  'Remaining Assets': { hi: 'बाकी कंटेंट/एसेट्स', hing: 'Baaki assets' },
  'Budget': { hi: 'बजट', hing: 'Budget' },
  'Definition of Done': { hi: 'काम पूरा होने की शर्त', hing: 'Done criteria' },
  'Design / Style': { hi: 'डिज़ाइन / स्टाइल', hing: 'Design / Style' },
  'Design Style': { hi: 'डिज़ाइन स्टाइल', hing: 'Design style' },
  'Domain & Hosting': { hi: 'डोमेन और होस्टिंग', hing: 'Domain & Hosting' },
  'Domain/Hosting': { hi: 'डोमेन / होस्टिंग', hing: 'Domain / Hosting' },
  'Counts': { hi: 'संख्या / काउंट', hing: 'Counts' },
  'Formats': { hi: 'फ़ाइल फ़ॉर्मेट', hing: 'File formats' },
  'Key Sections': { hi: 'मुख्य सेक्शन', hing: 'Key sections' },
  'Payment Methods': { hi: 'पेमेंट के तरीके', hing: 'Payment methods' },
  'Login Method': { hi: 'लॉगिन तरीका', hing: 'Login method' },
  'Budget Priority': { hi: 'बजट प्राथमिकता', hing: 'Budget priority' },
};

const CHECKLIST_PREFIX_MAP = [
  ['Delivery timeline:', { hi: 'डिलीवरी समयसीमा:', hing: 'Delivery timeline:' }],
  ['Agreed budget:', { hi: 'तय बजट:', hing: 'Agreed budget:' }],
  ['Design direction:', { hi: 'डिज़ाइन दिशा:', hing: 'Design direction:' }],
  ['Content responsibility:', { hi: 'कंटेंट ज़िम्मेदारी:', hing: 'Content responsibility:' }],
  ['Domain/Hosting:', { hi: 'डोमेन/होस्टिंग:', hing: 'Domain/Hosting:' }],
  ['Domain & Hosting:', { hi: 'डोमेन और होस्टिंग:', hing: 'Domain & Hosting:' }],
  ['Pages:', { hi: 'पेज:', hing: 'Pages:' }],
  ['Features:', { hi: 'फीचर्स:', hing: 'Features:' }],
];

function localizeFieldLabel(label, lang) {
  if (lang === 'en') return label;
  return LABEL_MAP[label]?.[lang] || label;
}

function localizeChecklistLine(line, lang) {
  if (lang === 'en' || typeof line !== 'string') return line;
  for (const [prefix, map] of CHECKLIST_PREFIX_MAP) {
    if (line.startsWith(prefix) && map[lang]) {
      return `${map[lang]}${line.slice(prefix.length)}`;
    }
  }
  const colonIdx = line.indexOf(':');
  if (colonIdx > 0) {
    const key = line.slice(0, colonIdx).trim();
    const loc = LABEL_MAP[key]?.[lang];
    if (loc) return `${loc}:${line.slice(colonIdx + 1)}`;
  }
  return line;
}

async function deliverApprovalPayload(approveRid, payloadObj) {
  const serialized = JSON.stringify(payloadObj);
  const wire = { rid: approveRid, replyText: serialized, sentAt: Date.now() };
  let localOk = false;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('briefready-replies');
      ch.postMessage(wire);
      ch.close();
      localOk = true;
    }
  } catch {
    /* ignore */
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`briefready_reply_${approveRid}`, JSON.stringify(wire));
      localOk = true;
    }
  } catch {
    /* ignore */
  }

  try {
    const res = await fetch('/api/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rid: approveRid, replyText: serialized }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.ok) return 'relay';
    }
  } catch {
    /* ignore */
  }
  return localOk ? 'local' : 'failed';
}

export default function ApprovalPage({
  initialLang = 'en',
  to = '',
  rid = '',
  approvalPayload = {},
}) {
  const [lang, setLang] = useState(['en', 'hi', 'hing'].includes(initialLang) ? initialLang : 'en');
  const [extraDecisions, setExtraDecisions] = useState({});
  const [lockedInfo, setLockedInfo] = useState(null);
  const [deliveryStatus, setDeliveryStatus] = useState('idle');
  const [changeText, setChangeText] = useState('');
  const [changeStatus, setChangeStatus] = useState('idle');
  const [sentChanges, setSentChanges] = useState([]);
  const [copied, setCopied] = useState(false);

  const ui = UI_TEXT[lang] || UI_TEXT.en;
  const {
    projectTypeLabel = 'Project',
    confirmedItems = [],
    checklist = [],
    extras = [],
  } = approvalPayload;

  const approveRid = rid ? `${rid}_approve` : '';

  async function handleApprove() {
    const now = Date.now();
    const approvedDate = formatShortDate(now);
    const info = {
      type: 'brief_approval',
      approvedAt: now,
      approvedDate,
      extraDecisions,
      postApprovalChanges: [],
    };
    setLockedInfo(info);
    if (!approveRid) return;
    setDeliveryStatus('sending');
    const st = await deliverApprovalPayload(approveRid, info);
    setDeliveryStatus(st);
  }

  async function handleAddPostApprovalChange(e) {
    e.preventDefault();
    const trimmed = changeText.trim();
    if (!trimmed || !lockedInfo) return;
    const now = Date.now();
    const newChange = {
      id: `chg_${now}`,
      text: trimmed,
      addedAt: now,
      dateLabel: formatShortDate(now),
    };
    const nextChanges = [...sentChanges, newChange];
    setSentChanges(nextChanges);
    setChangeText('');
    if (approveRid) {
      setChangeStatus('sending');
      const st = await deliverApprovalPayload(approveRid, {
        ...lockedInfo,
        postApprovalChanges: nextChanges,
      });
      setChangeStatus(st);
    }
  }

  const approvalReceiptText = lockedInfo
    ? [
        `BriefReady Approval — ${projectTypeLabel}`,
        `Status: Approved on ${lockedInfo.approvedDate}`,
        ...extras.map(
          (ex) =>
            `Extra (${ex.text}): ${extraDecisions[ex.id] || 'pending'}`
        ),
        ...sentChanges.map((c) => `Change after approval (${c.dateLabel}): ${c.text}`),
        `[BR-APPROVE:${lockedInfo.approvedDate}]`,
      ].join('\n')
    : '';

  return (
    <div className="client-shell approval-shell">
      <header className="topbar client-head" style={{ marginBottom: 14 }}>
        <div className="brand">
          <div className="brand-mark">BR</div>
          <div>
            <h2>{ui.title}</h2>
            <p className="brand-sub">{projectTypeLabel}</p>
          </div>
        </div>
        <div className="seg" aria-label="Language">
          {[
            { id: 'en', label: 'English' },
            { id: 'hi', label: 'हिंदी' },
            { id: 'hing', label: 'Hinglish' },
          ].map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={lang === l.id} className={lang === l.id ? 'on' : ''}
              onClick={() => setLang(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>
      </header>

      <p className="small muted" style={{ marginBottom: 14 }}>
        {ui.sub}
      </p>

      {lockedInfo && (
        <div className="notice notice-ok" style={{ marginBottom: 14, fontWeight: 600 }}>
          🔒 {ui.lockedPrefix} {lockedInfo.approvedDate}
          {deliveryStatus === 'sending' && <div className="small" style={{ fontWeight: 400, marginTop: 4 }}>{ui.sending}</div>}
          {deliveryStatus === 'relay' && <div className="small" style={{ fontWeight: 400, marginTop: 4 }}>✅ {ui.sentRelay}</div>}
          {deliveryStatus === 'local' && <div className="small" style={{ fontWeight: 400, marginTop: 4 }}>💾 {ui.sentLocal}</div>}
          {deliveryStatus === 'failed' && <div className="small" style={{ fontWeight: 400, marginTop: 4 }}>⚠️ {ui.sendFailed}</div>}
        </div>
      )}

      <section className="card">
        <h3 className="card-title" style={{ marginBottom: 10 }}>{ui.confirmedTitle}</h3>
        {confirmedItems.length === 0 ? (
          <p className="small muted">—</p>
        ) : (
          <ul className="checklist">
            {confirmedItems.map((it, idx) => (
              <li key={idx} className="ck-done">
                <span className="ck-box">✓</span>
                <span><strong>{localizeFieldLabel(it.label, lang)}:</strong> {it.value}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {checklist.length > 0 && (
        <section className="card">
          <h3 className="card-title" style={{ marginBottom: 10 }}>{ui.checklistTitle}</h3>
          <ul className="checklist">
            {checklist.map((line, idx) => (
              <li key={idx} className="ck-done">
                <span className="ck-box">✓</span>
                <span>{localizeChecklistLine(line, lang)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {extras.length > 0 && (
        <section className="card followup-card">
          <h3 className="card-title">{ui.extrasTitle}</h3>
          <p className="small muted" style={{ margin: '4px 0 12px' }}>{ui.extrasHint}</p>
          <div style={{ display: 'grid', gap: 10 }}>
            {extras.map((ex) => {
              const dec = extraDecisions[ex.id];
              return (
                <div
                  key={ex.id}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-2)',
                  }}
                >
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>+ {ex.text}</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      disabled={Boolean(lockedInfo)}
                      className={`btn btn-sm ${dec === 'approved' ? 'btn-wa' : 'btn-ghost'}`}
                      onClick={() => setExtraDecisions((prev) => ({ ...prev, [ex.id]: 'approved' }))}
                    >
                      ✓ {ui.approveOpt}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(lockedInfo)}
                      className={`btn btn-sm ${dec === 'rejected' ? 'btn-primary' : 'btn-ghost'}`}
                      style={dec === 'rejected' ? { background: 'var(--bad)', borderColor: 'var(--bad)' } : undefined}
                      onClick={() => setExtraDecisions((prev) => ({ ...prev, [ex.id]: 'rejected' }))}
                    >
                      ✕ {ui.rejectOpt}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {!lockedInfo ? (
        <button
          type="button"
          className="btn btn-primary btn-block client-submit"
          onClick={handleApprove}
        >
          ✓ {ui.approveBtn}
        </button>
      ) : (
        <>
          <section className="card" style={{ marginTop: 14 }}>
            <h3 className="card-title">{ui.laterTitle}</h3>
            <p className="small muted" style={{ margin: '4px 0 10px' }}>{ui.laterHint}</p>
            <form onSubmit={handleAddPostApprovalChange} style={{ display: 'grid', gap: 8 }}>
              <input
                type="text"
                value={changeText}
                onChange={(e) => setChangeText(e.target.value)}
                placeholder={ui.laterPlaceholder}
              />
              <button type="submit" className="btn btn-secondary" disabled={!changeText.trim()}>
                + {ui.laterBtn}
              </button>
            </form>
            {sentChanges.length > 0 && (
              <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
                <div className="small" style={{ color: changeStatus === 'failed' ? 'var(--bad)' : 'var(--ok)', fontWeight: 600 }}>
                  {changeStatus === 'failed'
                    ? ui.sendFailed
                    : changeStatus === 'local'
                      ? ui.laterLocal
                      : ui.laterSent}
                </div>
                {sentChanges.map((c) => (
                  <div key={c.id} className="notice notice-warn" style={{ marginTop: 0 }}>
                    <strong>Change after approval:</strong> {c.text} ({c.dateLabel})
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="row-actions" style={{ flexDirection: 'column', marginTop: 12 }}>
            <a
              className="btn btn-wa"
              href={waUrl(to, approvalReceiptText)}
              target="_blank"
              rel="noreferrer"
              style={{ minHeight: 44 }}
            >
              {ui.waBackup}
            </a>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                const ok = await copyText(approvalReceiptText);
                if (ok) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }
              }}
            >
              {copied ? ui.copied : ui.copyBtn}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
