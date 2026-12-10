import React, { useMemo, useState } from 'react';
import { QUESTIONS, FOLLOWUP_QUESTIONS, CLIENT_UI_TEXT } from '../data/questions.js';
import { getActiveFollowUps } from '../engine/questions.js';
import { buildClientReplyText, waUrl, smsUrl } from '../engine/reply.js';
import { copyText } from '../utils/clipboard.js';

export default function ClientForm({ ids, initialLang = 'en', to = '' }) {
  const [lang, setLang] = useState(['en', 'hi', 'hing'].includes(initialLang) ? initialLang : 'en');
  const [answers, setAnswers] = useState({});
  const [followUpAnswers, setFollowUpAnswers] = useState({});
  const [extraText, setExtraText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [submittedReply, setSubmittedReply] = useState('');
  const [copied, setCopied] = useState(false);

  const ui = CLIENT_UI_TEXT[lang] || CLIENT_UI_TEXT.en;
  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const activeFollowUpIds = useMemo(() => getActiveFollowUps(answers), [answers]);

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

  function handleSubmit(e) {
    e.preventDefault();
    const text = buildClientReplyText({
      ids,
      answers,
      followUps: followUpAnswers,
      extra: extraText,
      lang,
    });
    setSubmittedReply(text);
  }

  return (
    <div className="client-shell">
      <div className="card">
        <div className="brand" style={{ marginBottom: 10 }}>
          <div className="brand-mark">BR</div>
          <div>
            <h2>{ui.title}</h2>
            <div className="brand-sub">{ui.subtitle}</div>
          </div>
        </div>

        <div className="sample-bar">
          {[
            { id: 'en', label: 'English' },
            { id: 'hi', label: 'हिंदी' },
            { id: 'hing', label: 'Hinglish' },
          ].map((l) => (
            <button
              key={l.id}
              type="button"
              className={`chip ${lang === l.id ? 'active' : ''}`}
              onClick={() => setLang(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {ids.length === 0 ? (
        <div className="card">{ui.emptyForm}</div>
      ) : (
        <form onSubmit={handleSubmit}>
          {ids.map((slotId) => {
            const q = QUESTIONS[slotId];
            if (!q) return null;
            const prompt = q.missing[lang] || q.missing.en;
            const selected = answers[slotId];

            return (
              <div key={slotId} className="card">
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
                        className={`option-btn ${isSelected ? 'selected' : ''}`}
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
                        className={`option-btn ${isSelected ? 'selected' : ''}`}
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

          <button type="submit" className="btn btn-primary" style={{ width: '100%', minHeight: 48 }}>
            {ui.submitBtn}
          </button>
        </form>
      )}

      {submittedReply && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3 className="card-title">{ui.readyTitle}</h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '4px 0 10px' }}>
            {ui.readySub}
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
