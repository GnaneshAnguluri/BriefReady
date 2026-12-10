import React, { useMemo, useState } from 'react';
import { analyzeMessage } from '../engine/analyze.js';
import { analyzeWithAI } from '../engine/aiAnalyze.js';
import { clarity, trafficLight } from '../engine/score.js';
import { pickQuestions } from '../engine/questions.js';
import { makeLink } from '../engine/link.js';
import { stillSupported, quoteExists } from '../engine/text.js';
import {
  mergeReplyIntoBrief,
  buildDeliverables,
  formatBriefForCopy,
} from '../engine/reply.js';
import { QUESTIONS } from '../data/questions.js';
import { copyText } from '../utils/clipboard.js';

const SAMPLES = [
  {
    label: 'Vague Website',
    text: 'Build a modern website quickly.',
  },
  {
    label: 'Bakery Order',
    text: 'Bakery website, online ordering, by 20 Dec, cousin will send photos',
  },
  {
    label: 'Hinglish',
    text: 'Bhai ek simple sa website chahiye, jaldi, Amazon jaisa',
  },
  {
    label: 'Email',
    text: `Subject: New Website Inquiry\nHi Team,\n\nWe need a website for our dental clinic with Home, About, Contact pages and a contact form. Budget is Rs 15,000. Launch by 25 Nov.\n\nThanks & Regards,\nDr. Sharma\nSent from my iPhone`,
  },
  {
    label: 'Logo Request',
    text: 'Need a minimalist logo for my coffee brand within 1 week. Budget Rs 5000.',
  },
];

function HighlightedMessage({ text, items, activeSlotId }) {
  const highlights = useMemo(() => {
    const list = [];
    for (const item of items) {
      if (!item.quote || item.source !== 'original') continue;
      if (item.status !== 'confirmed' && item.status !== 'unclear') continue;
      const idx = text.toLowerCase().indexOf(item.quote.toLowerCase());
      if (idx !== -1) {
        list.push({
          start: idx,
          end: idx + item.quote.length,
          status: item.status,
          slotId: item.id,
        });
      }
    }
    list.sort((a, b) => a.start - b.start);
    // Remove overlapping spans
    const clean = [];
    let lastEnd = 0;
    for (const h of list) {
      if (h.start >= lastEnd) {
        clean.push(h);
        lastEnd = h.end;
      }
    }
    return clean;
  }, [text, items]);

  if (!text) return null;

  const parts = [];
  let cursor = 0;
  highlights.forEach((h, i) => {
    if (h.start > cursor) {
      parts.push(<span key={`t-${i}`}>{text.slice(cursor, h.start)}</span>);
    }
    const isActive = activeSlotId === h.slotId;
    parts.push(
      <mark
        key={`h-${i}`}
        className={`hl-quote ${h.status} ${isActive ? 'active-proof' : ''}`}
      >
        {text.slice(h.start, h.end)}
      </mark>
    );
    cursor = h.end;
  });
  if (cursor < text.length) {
    parts.push(<span key="tail">{text.slice(cursor)}</span>);
  }

  return <div className="proof-box">{parts}</div>;
}

export default function Freelancer() {
  const [rawInput, setRawInput] = useState(SAMPLES[0].text);
  const [analysis, setAnalysis] = useState(() => analyzeMessage(SAMPLES[0].text));
  const [items, setItems] = useState(() => analysis.items);
  const [activeSlotId, setActiveSlotId] = useState(null);

  // Smart AI Mode & optional local Gemini API key (BYOK)
  const [engineMode, setEngineMode] = useState('ai');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiNotice, setAiNotice] = useState(null);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [localApiKey, setLocalApiKey] = useState(() =>
    typeof localStorage !== 'undefined' ? localStorage.getItem('briefready_gemini_key') || '' : ''
  );

  // Quote-lock manual verification ("Ye client ne bola tha")
  const [quotePromptSlot, setQuotePromptSlot] = useState(null);
  const [manualQuoteInput, setManualQuoteInput] = useState('');
  const [quoteError, setQuoteError] = useState('');

  // Client Link state
  const [lang, setLang] = useState('en');
  const [freelancerPhone, setFreelancerPhone] = useState('919876543210');
  const [generatedLink, setGeneratedLink] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  // Screen 3: Reply Paste-back & Deliverables
  const [replyInput, setReplyInput] = useState('');
  const [replyNotice, setReplyNotice] = useState(null);
  const [followUpDetails, setFollowUpDetails] = useState([]);
  const [extraRequests, setExtraRequests] = useState([]);
  const [briefCopied, setBriefCopied] = useState(false);

  const statesMap = useMemo(
    () => Object.fromEntries(items.map((it) => [it.id, it])),
    [items]
  );

  const score = useMemo(
    () => clarity(analysis.activeSlots, statesMap),
    [analysis.activeSlots, statesMap]
  );
  const light = trafficLight(score);

  const counts = useMemo(() => {
    const c = { confirmed: 0, unclear: 0, missing: 0, assumption: 0 };
    for (const it of items) {
      if (c[it.status] !== undefined) c[it.status]++;
    }
    return c;
  }, [items]);

  const pickedQuestions = useMemo(
    () => pickQuestions(analysis.activeSlots, statesMap, 7),
    [analysis.activeSlots, statesMap]
  );

  const deliverables = useMemo(
    () => buildDeliverables(items, followUpDetails, extraRequests),
    [items, followUpDetails, extraRequests]
  );

  async function handleAnalyze(textToAnalyze = rawInput, forcedMode = engineMode) {
    setAiNotice(null);
    setActiveSlotId(null);
    setGeneratedLink('');
    setReplyNotice(null);
    setFollowUpDetails([]);
    setExtraRequests([]);
    setQuotePromptSlot(null);

    if (!String(textToAnalyze || '').trim()) {
      const emptyRes = analyzeMessage('');
      setAnalysis(emptyRes);
      setItems(emptyRes.items);
      return;
    }

    if (forcedMode === 'ai') {
      setIsAnalyzing(true);
      try {
        const aiRes = await analyzeWithAI(textToAnalyze, { apiKey: localApiKey });
        setAnalysis(aiRes);
        setItems(aiRes.items);
        setAiNotice({ type: 'info', text: 'Analyzed with Smart AI + Quote-Lock verification.' });
        setIsAnalyzing(false);
        return;
      } catch (err) {
        const fallbackRes = analyzeMessage(textToAnalyze);
        setAnalysis(fallbackRes);
        setItems(fallbackRes.items);
        setAiNotice({
          type: 'warn',
          text: `${err.message} Fell back to Fast Rules mode.`,
        });
        setIsAnalyzing(false);
        return;
      }
    }

    const res = analyzeMessage(textToAnalyze);
    setAnalysis(res);
    setItems(res.items);
  }

  function handleSaveLocalKey(val) {
    setLocalApiKey(val);
    if (typeof localStorage !== 'undefined') {
      if (val.trim()) {
        localStorage.setItem('briefready_gemini_key', val.trim());
      } else {
        localStorage.removeItem('briefready_gemini_key');
      }
    }
  }

  function handleEditItem(slotId, newValue) {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== slotId) return it;
        const trimmed = newValue.trim();
        if (!trimmed) {
          return {
            ...it,
            value: newValue,
            status: 'missing',
            source: 'unresolved',
          };
        }
        // Quote-lock check: if no quote or new words aren't in quote -> Assumption
        const supported = it.quote && stillSupported(it.originalValue, newValue, it.quote);
        if (supported && it.source !== 'unresolved') {
          return {
            ...it,
            value: newValue,
            status: it.status === 'assumption' ? 'confirmed' : it.status,
          };
        }
        return {
          ...it,
          value: newValue,
          status: 'assumption',
          source: 'assumption',
        };
      })
    );
  }

  function handleVerifyClientQuote(slotId) {
    const q = manualQuoteInput.trim();
    if (!q) {
      setQuoteError('Type or paste the exact phrase from the client message.');
      return;
    }
    if (!quoteExists(analysis.originalText, q)) {
      setQuoteError('Quote not found in original client message. No-Invention rule blocks unverified confirmation.');
      return;
    }
    setItems((prev) =>
      prev.map((it) =>
        it.id === slotId
          ? {
              ...it,
              value: it.value || q,
              originalValue: it.value || q,
              status: 'confirmed',
              source: 'original',
              quote: q,
            }
          : it
      )
    );
    setQuotePromptSlot(null);
    setManualQuoteInput('');
    setQuoteError('');
  }

  function handleGenerateLink() {
    const ids = pickedQuestions.map((q) => q.id);
    const url = makeLink(ids, lang, freelancerPhone);
    setGeneratedLink(url);
    setLinkCopied(false);
  }

  function handleMergeReply() {
    const res = mergeReplyIntoBrief(items, replyInput);
    if (res.error) {
      setReplyNotice({ type: 'warn', text: res.error });
      return;
    }
    setItems(res.items);
    setFollowUpDetails(res.followUpDetails);
    setExtraRequests(res.extraRequests);
    setReplyNotice({
      type: res.isFallback ? 'warn' : 'info',
      text: res.isFallback
        ? 'No [BR:...] code line found — applied best-effort parsing from readable lines. Please review.'
        : 'Client reply merged! Confirmed items updated with source: Client.',
    });
  }

  async function handleCopyBrief() {
    const text = formatBriefForCopy({
      projectType: analysis.projectType,
      score,
      light,
      briefItems: items,
      deliverables,
    });
    const ok = await copyText(text);
    if (ok) {
      setBriefCopied(true);
      setTimeout(() => setBriefCopied(false), 2000);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">BR</div>
          <div>
            <h2>BriefReady</h2>
            <div className="brand-sub">Don&apos;t guess the brief. Clarify it.</div>
          </div>
        </div>
        <div className="sample-bar">
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
            Demo Samples:
          </span>
          {SAMPLES.map((s) => (
            <button
              key={s.label}
              className="chip"
              onClick={() => {
                setRawInput(s.text);
                handleAnalyze(s.text, 'rules');
              }}
            >
              {s.label}
            </button>
          ))}
          <button
            className={`chip ${showKeyBox || localApiKey ? 'active' : ''}`}
            onClick={() => setShowKeyBox((v) => !v)}
            title="Optional local Gemini API key for Smart AI Mode"
          >
            ⚙️ {localApiKey ? 'AI Key Saved' : 'AI Key'}
          </button>
        </div>
      </header>

      {showKeyBox && (
        <section className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">
            <h3 className="card-title">Optional Local Gemini API Key (BYOK)</h3>
            <button className="btn btn-secondary btn-sm" onClick={() => setShowKeyBox(false)}>
              Close
            </button>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
            On Vercel, set <code>GEMINI_API_KEY</code> in Environment Variables. For local testing,
            you can paste a Gemini API key here (stored only in your browser&apos;s localStorage).
          </p>
          <input
            type="password"
            value={localApiKey}
            onChange={(e) => handleSaveLocalKey(e.target.value)}
            placeholder="AIza..."
          />
        </section>
      )}

      <div className="grid-2">
        {/* LEFT COLUMN: Screen 1 — Input, Proof Trail & Link Generator */}
        <div>
          <section className="card">
            <div className="card-header">
              <h3 className="card-title">1. Paste Client Message</h3>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button
                  type="button"
                  className={`chip ${engineMode === 'ai' ? 'active' : ''}`}
                  onClick={() => setEngineMode('ai')}
                >
                  ✨ Smart AI
                </button>
                <button
                  type="button"
                  className={`chip ${engineMode === 'rules' ? 'active' : ''}`}
                  onClick={() => setEngineMode('rules')}
                >
                  ⚡ Fast Rules
                </button>
                <span className="badge source">{analysis.projectType.label}</span>
              </div>
            </div>
            <textarea
              rows={5}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="Paste client WhatsApp chat or email here..."
            />
            <div className="row-actions">
              <button
                className="btn btn-primary"
                disabled={isAnalyzing}
                onClick={() => handleAnalyze(rawInput)}
              >
                {isAnalyzing ? 'Analyzing with AI...' : 'Analyze Message'}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setRawInput('');
                  handleAnalyze('', 'rules');
                }}
              >
                Clear
              </button>
            </div>
            {aiNotice && (
              <div className={`alert ${aiNotice.type === 'warn' ? 'alert-warn' : 'alert-info'}`}>
                {aiNotice.text}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h3 className="card-title">Proof Trail (Original Message)</h3>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Click any brief item to highlight quote
              </span>
            </div>
            <HighlightedMessage
              text={analysis.originalText}
              items={items}
              activeSlotId={activeSlotId}
            />
          </section>

          <section className="card">
            <div className="card-header">
              <h3 className="card-title">2. Generate Client Clarification Link</h3>
              <span className="badge source">{pickedQuestions.length} questions</span>
            </div>

            {pickedQuestions.length === 0 ? (
              <div className="alert alert-info">
                All key slots are confirmed! No client clarification link needed.
              </div>
            ) : (
              <>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 10 }}>
                  Only unclear &amp; missing items are included (priority order):{' '}
                  <strong>
                    {pickedQuestions.map((q) => QUESTIONS[q.id]?.id || q.id).join(', ')}
                  </strong>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                    Client Form Language
                  </div>
                  <div className="sample-bar">
                    {[
                      { id: 'en', label: 'English' },
                      { id: 'hi', label: 'हिंदी (Hindi)' },
                      { id: 'hing', label: 'Hinglish' },
                    ].map((l) => (
                      <button
                        key={l.id}
                        className={`chip ${lang === l.id ? 'active' : ''}`}
                        onClick={() => setLang(l.id)}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                    Your WhatsApp / Phone (with country code, e.g. 91XXXXXXXXXX)
                  </div>
                  <input
                    type="tel"
                    value={freelancerPhone}
                    onChange={(e) => setFreelancerPhone(e.target.value)}
                    placeholder="919876543210"
                  />
                </div>

                <button className="btn btn-primary" onClick={handleGenerateLink}>
                  Generate Client Link
                </button>

                {generatedLink && (
                  <div className="link-box">
                    <div className="mono">{generatedLink}</div>
                    <div className="row-actions">
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={async () => {
                          const ok = await copyText(generatedLink);
                          if (ok) {
                            setLinkCopied(true);
                            setTimeout(() => setLinkCopied(false), 2000);
                          }
                        }}
                      >
                        {linkCopied ? 'Link Copied!' : 'Copy Link'}
                      </button>
                      <a
                        className="btn btn-primary btn-sm"
                        href={generatedLink}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open Client Form ↗
                      </a>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Clarity Score, Editable Brief (Quote-Lock) & Screen 3 Result */}
        <div>
          <section className="card">
            <div className="clarity-banner">
              <div className="score-ring">
                <div className={`traffic-dot ${light}`} />
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800 }}>{score}% Clarity</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Weighted share of confirmed key decisions
                  </div>
                </div>
              </div>
              <div className="status-counts">
                <span className="badge confirmed">{counts.confirmed} Confirmed</span>
                <span className="badge unclear">{counts.unclear} Unclear</span>
                <span className="badge missing">{counts.missing} Missing</span>
                {counts.assumption > 0 && (
                  <span className="badge assumption">{counts.assumption} Assumption</span>
                )}
              </div>
            </div>

            <div className="card-header">
              <h3 className="card-title">Editable Brief (Quote-Locked)</h3>
              <button className="btn btn-secondary btn-sm" onClick={handleCopyBrief}>
                {briefCopied ? 'Copied!' : 'Copy Brief'}
              </button>
            </div>

            {items.map((item) => (
              <div
                key={item.id}
                className={`brief-item ${activeSlotId === item.id ? 'selected' : ''} ${
                  item.status === 'assumption' ? 'assumption-card' : ''
                }`}
                onClick={() => setActiveSlotId(item.id)}
              >
                <div className="brief-item-top">
                  <strong>{item.label}</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span className={`badge ${item.status}`}>
                      {item.status === 'assumption'
                        ? 'Assumption'
                        : item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                    </span>
                    <span className="badge source">Source: {item.source}</span>
                  </div>
                </div>

                <input
                  type="text"
                  value={item.value}
                  onChange={(e) => handleEditItem(item.id, e.target.value)}
                  placeholder={`No verified ${item.label.toLowerCase()} yet...`}
                />

                {item.quote && (
                  <div className="evidence-line">
                    Evidence: <span className="mono">&ldquo;{item.quote}&rdquo;</span>
                  </div>
                )}

                {item.status !== 'confirmed' && (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setQuotePromptSlot(quotePromptSlot === item.id ? null : item.id);
                        setManualQuoteInput('');
                        setQuoteError('');
                      }}
                    >
                      Ye client ne bola tha (Verify Quote)
                    </button>
                  </div>
                )}

                {quotePromptSlot === item.id && (
                  <div
                    style={{ marginTop: 8, padding: 8, background: '#fff', borderRadius: 6 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={manualQuoteInput}
                      onChange={(e) => setManualQuoteInput(e.target.value)}
                      placeholder="Paste exact phrase from original message..."
                    />
                    {quoteError && (
                      <div className="alert alert-warn" style={{ marginTop: 6 }}>
                        {quoteError}
                      </div>
                    )}
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleVerifyClientQuote(item.id)}
                      >
                        Verify &amp; Confirm
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </section>

          <section className="card">
            <div className="card-header">
              <h3 className="card-title">3. Paste Client Reply (Screen 3)</h3>
            </div>
            <textarea
              rows={4}
              value={replyInput}
              onChange={(e) => setReplyInput(e.target.value)}
              placeholder="Paste the WhatsApp / SMS reply from your client here..."
            />
            <div className="row-actions">
              <button className="btn btn-primary" onClick={handleMergeReply}>
                Merge Client Reply
              </button>
            </div>
            {replyNotice && (
              <div
                className={`alert ${
                  replyNotice.type === 'warn' ? 'alert-warn' : 'alert-info'
                }`}
              >
                {replyNotice.text}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h3 className="card-title">Deliverables Checklist</h3>
              <button className="btn btn-secondary btn-sm" onClick={handleCopyBrief}>
                {briefCopied ? 'Copied!' : 'Copy Plain Text'}
              </button>
            </div>

            <div className="checklist-group">
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--confirmed-text)', marginBottom: 6 }}>
                CONFIRMED DELIVERABLES ({deliverables.confirmedDeliverables.length})
              </div>
              {deliverables.confirmedDeliverables.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 10 }}>
                  None confirmed yet.
                </div>
              ) : (
                deliverables.confirmedDeliverables.map((d) => (
                  <div key={d.id} className="checklist-row">
                    <span>✓ {d.text}</span>
                    <span className="badge source">{d.source}</span>
                  </div>
                ))
              )}
            </div>

            {deliverables.pendingItems.length > 0 && (
              <div className="checklist-group">
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                  PENDING CLARIFICATION ({deliverables.pendingItems.length})
                </div>
                {deliverables.pendingItems.map((p) => (
                  <div key={p.id} className="checklist-row">
                    <span>○ {p.label}</span>
                    <span className={`badge ${p.status}`}>{p.status}</span>
                  </div>
                ))}
              </div>
            )}

            {deliverables.extraApprovals.length > 0 && (
              <div className="checklist-group">
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--assumption-text)', marginBottom: 6 }}>
                  EXTRA REQUESTS — PENDING APPROVAL ({deliverables.extraApprovals.length})
                </div>
                {deliverables.extraApprovals.map((e) => (
                  <div key={e.id} className="checklist-row">
                    <span>? {e.text}</span>
                    <span className="badge assumption">Pending Approval</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
