import React, { useMemo, useState } from 'react';
import { QUESTIONS, FOLLOWUP_QUESTIONS, CLIENT_UI_TEXT } from '../data/questions.js';
import { getActiveFollowUps } from '../engine/questions.js';
import { buildClientReplyText, waUrl, smsUrl } from '../engine/reply.js';
import { copyText } from '../utils/clipboard.js';

export default function ClientForm({
  ids,
  initialLang = 'en',
  to = '',
  rid = '',
  quotes = {},
  customPrompts = {},
  aiQuestions = [],
}) {
  const [lang, setLang] = useState(['en', 'hi', 'hing'].includes(initialLang) ? initialLang : 'en');
  const [answers, setAnswers] = useState({});
  const [followUpAnswers, setFollowUpAnswers] = useState({});
  const [aiAnswers, setAiAnswers] = useState({});
  const [extraText, setExtraText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [submittedReply, setSubmittedReply] = useState('');
  const [deliveryStatus, setDeliveryStatus] = useState('idle');
  const [copied, setCopied] = useState(false);

  const ui = CLIENT_UI_TEXT[lang] || CLIENT_UI_TEXT.en;
  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const activeFollowUpIds = useMemo(() => getActiveFollowUps(answers), [answers]);
  const validIds = ids.filter((id) => QUESTIONS[id]);
  const totalQuestions = validIds.length + aiQuestions.length;
  const answeredStandard = validIds.filter((id) => {
    const v = answers[id];
    return Array.isArray(v) ? v.length > 0 : Boolean(v);
  }).length;
  const answeredAi = aiQuestions.filter((aq) => Boolean(aiAnswers[aq.id]?.trim())).length;
  const answeredCount = answeredStandard + answeredAi;
  const progress = totalQuestions ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  function toggleOption(slotId, optId, type, isFollowUp = false) {
    const setter = isFollowUp ? setFollowUpAnswers : setAnswers;
    setter((prev) => {
      if (type === 'single') {
        return { ...prev, [slotId]: optId };
      }
      const current = Array.isArray(prev[slotId]) ? prev[slotId] : [];
      const exists = current.includes(optId);
      return {
        ...prev,
        [slotId]: exists ? current.filter((x) => x !== optId) : [...current, optId],
      };
    });
  }

  function handleVoiceInput() {
    if (!SpeechRecognition || isListening) return;
    const rec = new SpeechRecognition();
    rec.lang = lang === 'en' ? 'en-IN' : 'hi-IN';
    rec.interimResults = false;
    setIsListening(true);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setExtraText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    rec.start();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const text = buildClientReplyText({
      ids,
      answers,
      followUps: followUpAnswers,
      aiQuestions,
      aiAnswers,
      extra: extraText,
      lang,
    });
    setSubmittedReply(text);

    if (!rid || !text) {
      setDeliveryStatus('idle');
      return;
    }

    setDeliveryStatus('sending');
    const payload = { rid, replyText: text, sentAt: Date.now() };
    let localDelivered = false;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('briefready-replies');
        ch.postMessage(payload);
        ch.close();
        localDelivered = true;
      }
    } catch {
      // Ignore BroadcastChannel unavailability
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`briefready_reply_${rid}`, JSON.stringify(payload));
        localDelivered = true;
      }
    } catch {
      // Ignore localStorage quota/private-mode errors
    }

    try {
      const res = await fetch('/api/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rid, replyText: text }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.ok) {
          setDeliveryStatus('relay');
          return;
        }
      }
      setDeliveryStatus(localDelivered ? 'local' : 'failed');
    } catch {
      setDeliveryStatus(localDelivered ? 'local' : 'failed');
    }
  }

  return (
    <div className="client-shell clarification-shell">
      <div className="card client-head">
        <div className="brand" style={{ marginBottom: 12 }}>
          <div className="brand-mark">BR</div>
          <div>
            <h2>{ui.title}</h2>
            <p className="brand-sub">{ui.subtitle}</p>
          </div>
        </div>

        <div className="seg" style={{ marginBottom: 12 }}>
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
        {totalQuestions > 0 && (
          <div className="progress" aria-label={`${answeredCount} of ${totalQuestions} answered`}>
            <div className="progress-bar">
              <span style={{ width: `${progress}%` }} />
            </div>
            <span className="small muted">
              {answeredCount}/{totalQuestions}
            </span>
          </div>
        )}
      </div>

      {validIds.length === 0 && aiQuestions.length === 0 ? (
        <div className="card">{ui.emptyForm}</div>
      ) : (
        <form onSubmit={handleSubmit}>
          {validIds.map((slotId, idx) => {
            const q = QUESTIONS[slotId];
            const prompt =
              (lang === initialLang && customPrompts[slotId]) ||
              (quotes[slotId]
                ? (q.vague[lang] || q.vague.en).replace('{quote}', quotes[slotId])
                : q.missing[lang] || q.missing.en);
            const selected = answers[slotId];

            return (
              <div key={slotId} className="card q-card">
                <div className="q-num">
                  {idx + 1} / {totalQuestions}
                  {q.type === 'multi' && <span> · {lang === 'hi' ? 'एक से ज़्यादा चुन सकते हैं' : lang === 'hing' ? 'Ek se zyada choose kar sakte hain' : 'Pick all that apply'}</span>}
                </div>
                <h3 className="card-title">{prompt}</h3>
                <div className="option-grid">
                  {q.options.map((opt) => {
                    const isSelected =
                      q.type === 'single'
                        ? selected === opt.id
                        : Array.isArray(selected) && selected.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isSelected} className={`option-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => toggleOption(slotId, opt.id, q.type, false)}
                      >
                        <span>{opt[lang] || opt.en}</span>
                        <span>{isSelected ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {aiQuestions.map((aq, idx) => {
            const selected = aiAnswers[aq.id] || '';
            const aqLabel = aq.labelMap?.[lang] || aq.label;
            const aqText = aq.textMap?.[lang] || aq.text;
            return (
              <div key={aq.id} className="card q-card followup-card">
                <div className="q-num" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>
                    {validIds.length + idx + 1} / {totalQuestions} · {aqLabel}
                  </span>
                  <span className="badge b-confirmed" style={{ fontSize: 11 }}>{ui.aiTailoredBadge}</span>
                </div>
                <h3 className="card-title">{aqText}</h3>
                {aq.options.length > 0 ? (
                  <div className="option-grid">
                    {aq.options.map((opt, optIdx) => {
                      const optDisplay = aq.optionsMap?.[optIdx]?.[lang] || opt;
                      const isSelected = selected === opt || selected === optDisplay;
                      return (
                        <button
                          key={`${aq.id}_${optIdx}`}
                          type="button"
                          aria-pressed={isSelected} className={`option-btn ${isSelected ? 'selected' : ''}`}
                          onClick={() => setAiAnswers((prev) => ({ ...prev, [aq.id]: opt }))}
                        >
                          <span>{optDisplay}</span>
                          <span>{isSelected ? '✓' : ''}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <input
                    type="text"
                    style={{ marginTop: 10 }}
                    value={selected}
                    onChange={(e) => setAiAnswers((prev) => ({ ...prev, [aq.id]: e.target.value }))}
                    placeholder={ui.typeAnswerPlaceholder}
                  />
                )}
              </div>
            );
          })}

          {activeFollowUpIds.map((fId) => {
            const fq = FOLLOWUP_QUESTIONS[fId];
            if (!fq) return null;
            const selected = followUpAnswers[fId];
            return (
              <div key={fId} className="card followup-card">
                <div style={{ marginBottom: 6 }}>
                  <span className="badge source">{ui.followUpBadge}</span>
                </div>
                <h3 className="card-title">{fq.prompt[lang] || fq.prompt.en}</h3>
                <div className="option-grid">
                  {fq.options.map((opt) => {
                    const isSelected =
                      fq.type === 'single'
                        ? selected === opt.id
                        : Array.isArray(selected) && selected.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isSelected} className={`option-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => toggleOption(fId, opt.id, fq.type, true)}
                      >
                        <span>{opt[lang] || opt.en}</span>
                        <span>{isSelected ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">{ui.extraLabel}</h3>
              {SpeechRecognition && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleVoiceInput}
                >
                  🎤 {isListening ? ui.listeningBtn : ui.speakBtn}
                </button>
              )}
            </div>
            <textarea
              rows={3}
              value={extraText}
              onChange={(e) => setExtraText(e.target.value)}
              placeholder={ui.extraPlaceholder}
            />
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
              {ui.micNote}
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block client-submit"
            disabled={answeredCount === 0 && !extraText.trim()}
          >
            {ui.submitBtn}
          </button>
        </form>
      )}

      {submittedReply && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3 className="card-title">{ui.readyTitle}</h3>
          {rid && deliveryStatus !== 'idle' && (
            <div
              className={`notice ${
                deliveryStatus === 'relay'
                  ? 'notice-ok'
                  : deliveryStatus === 'failed'
                    ? 'notice-warn'
                    : 'notice-info'
              }`}
              style={{ marginTop: 10, marginBottom: 10 }}
            >
              {deliveryStatus === 'sending' && `⏳ ${ui.autoSending}`}
              {deliveryStatus === 'relay' && `✅ ${ui.autoSentRelay}`}
              {deliveryStatus === 'local' && `💾 ${ui.autoSentLocal}`}
              {deliveryStatus === 'failed' && `⚠️ ${ui.autoSendFail}`}
            </div>
          )}
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '4px 0 10px' }}>
            {rid && deliveryStatus === 'relay' ? ui.manualBackupLabel : ui.readySub}
          </p>
          <div className="proof-box mono" style={{ fontSize: 12 }}>
            {submittedReply}
          </div>
          <div className="row-actions" style={{ flexDirection: 'column' }}>
            <a
              className="btn btn-wa"
              href={waUrl(to, submittedReply)}
              target="_blank"
              rel="noreferrer"
              style={{ minHeight: 46 }}
            >
              {ui.waBtn}
            </a>
            <a
              className="btn btn-sms"
              href={smsUrl(to, submittedReply)}
              style={{ minHeight: 46 }}
            >
              {ui.smsBtn}
            </a>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                const ok = await copyText(submittedReply);
                if (ok) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }
              }}
            >
              {copied ? ui.copied : ui.copyBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
