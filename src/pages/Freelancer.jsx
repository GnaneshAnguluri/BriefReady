import React, { useEffect, useMemo, useRef, useState } from 'react';
import { analyzeMessage } from '../engine/analyze.js';
import { analyzeWithAI } from '../engine/aiAnalyze.js';
import { clarity, trafficLight } from '../engine/score.js';
import { pickQuestions, buildQuestionList } from '../engine/questions.js';
import { makeLink, makeApprovalLink } from '../engine/link.js';
import { downloadBriefPdf } from '../engine/pdf.js';
import { stillSupported, quoteExists } from '../engine/text.js';
import { mergeReplyIntoBrief, mergeAIExtractedReply, parseReply, buildDeliverables, waUrl, smsUrl } from '../engine/reply.js';
import { formatBrief, formatQuestionsMessage, formatClientScope, formatFormInviteMessage } from '../engine/format.js';
import { findRisks } from '../engine/risks.js';
import { UNCLEAR_HINTS, MISSING_HINTS, VERDICT } from '../data/hints.js';
import { copyText } from '../utils/clipboard.js';
import { getProjectsStorageKey } from '../engine/auth.js';

const SAMPLES = [
  { label: 'Vague website', text: 'Build a modern website quickly.' },
  { label: 'Bakery order', text: 'Bakery website, online ordering, by 20 Dec, cousin will send photos' },
  { label: 'Hinglish', text: 'Bhai ek simple sa website chahiye, jaldi, Amazon jaisa' },
  {
    label: 'Email',
    text: `Subject: New Website Inquiry\nHi Team,\n\nWe need a website for our dental clinic with Home, About, Contact pages and a contact form. Budget is Rs 15,000. Launch by 25 Nov.\n\nThanks & Regards,\nDr. Sharma\nSent from my iPhone`,
  },
  { label: 'Instagram', text: 'Need 10 instagram posts for my cafe every month, budget 5k, need them by next week' },
  { label: 'Logo', text: 'Need a minimalist logo for my coffee brand within 1 week. Budget Rs 5000.' },
];

const LANGS = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिंदी' },
  { id: 'hing', label: 'Hinglish' },
];

const quotesOf = (it) => (it.quotes?.length ? it.quotes : it.quote ? [it.quote] : []);

function makeBriefTitle(rawInput, projectType) {
  const clean = String(rawInput || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Blank brief';
  const short = clean.length > 34 ? `${clean.slice(0, 34).trim()}…` : clean;
  return projectType?.label ? `${projectType.label}: ${short}` : short;
}

function makeReplyId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `br_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `br_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function loadSavedProjects(storageCfg) {
  try {
    const rawList = localStorage.getItem(storageCfg.projectsKey);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed?.list) && parsed.list.length > 0) {
        return parsed;
      }
    }
    const legacyRaw = storageCfg.legacyKey ? localStorage.getItem(storageCfg.legacyKey) : null;
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy) {
        const id = 'brief_1';
        return {
          activeId: id,
          list: [{ id, title: makeBriefTitle(legacy.rawInput, legacy.projectType), score: 0, ...legacy }],
        };
      }
    }
  } catch {
    /* ignore corrupted storage */
  }
  return null;
}

function getInitials(name = 'BR') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                         */
/* ------------------------------------------------------------------ */

function ScoreRing({ score, light }) {
  const r = 28;
  const c = 2 * Math.PI * r;
  return (
    <div className={`ring ring-${light}`} aria-label={`Clarity ${score} percent`}>
      <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
        <circle cx="36" cy="36" r={r} className="ring-track" />
        <circle
          cx="36"
          cy="36"
          r={r}
          className="ring-value"
          strokeDasharray={c}
          strokeDashoffset={c - (c * score) / 100}
        />
      </svg>
      <span className="ring-label"><strong>{score}%</strong><small>Clarity</small></span>
    </div>
  );
}

function StatusBadge({ item }) {
  if (item.status === 'confirmed') {
    return (
      <span className="badge b-confirmed">
        {item.source === 'client' ? '✓ Client answered' : '✓ Client said this'}
      </span>
    );
  }
  if (item.status === 'assumption') {
    return <span className="badge b-assumption">Your assumption, not confirmed</span>;
  }
  if (item.status === 'unclear') return <span className="badge b-unclear">Unclear</span>;
  return <span className="badge b-missing">To be confirmed</span>;
}

function SectionHead({ tone, icon, title, count, hint, collapsed, controls, onToggle }) {
  return (
    <div className={`section-head tone-${tone}`}>
      <span className="section-icon" aria-hidden="true">
        {icon}
      </span>
      <div className="section-titles">
        <h3>
          {title} {count !== null && count !== undefined && <span className="count">{count}</span>}
        </h3>
        {hint && <p>{hint}</p>}
      </div>
      {onToggle && (
        <button type="button" className="section-toggle"
          aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${title}`}
          aria-expanded={!collapsed} aria-controls={controls}
          onClick={onToggle} title={collapsed ? 'Expand section' : 'Collapse section'}>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="m5 8 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
      )}
    </div>
  );
}

function HighlightedMessage({ text, items, projectQuote, activeId, onPick }) {
  const spans = useMemo(() => {
    const list = [];
    const lower = text.toLowerCase();
    const add = (quote, tone, id) => {
      if (!quote) return;
      const idx = lower.indexOf(quote.toLowerCase());
      if (idx !== -1) list.push({ start: idx, end: idx + quote.length, tone, id });
    };
    add(projectQuote, 'confirmed', '__project');
    for (const it of items) {
      if (it.source !== 'original') continue;
      if (!['confirmed', 'unclear', 'assumption'].includes(it.status)) continue;
      const tone = it.originalStatus === 'unclear' ? 'unclear' : 'confirmed';
      for (const qt of quotesOf(it)) add(qt, tone, it.id);
    }
    list.sort((a, b) => a.start - b.start);
    const clean = [];
    let lastEnd = 0;
    for (const s of list) {
      if (s.start >= lastEnd) {
        clean.push(s);
        lastEnd = s.end;
      }
    }
    return clean;
  }, [text, items, projectQuote]);

  if (!text.trim()) {
    return <p className="muted small">The client's message will appear here, quoted word for word.</p>;
  }

  const parts = [];
  let cursor = 0;
  spans.forEach((s, i) => {
    if (s.start > cursor) parts.push(<span key={`t${i}`}>{text.slice(cursor, s.start)}</span>);
    parts.push(
      <mark
        key={`m${i}`}
        className={`hl hl-${s.tone} ${activeId === s.id ? 'hl-active' : ''}`}
        onClick={() => s.id !== '__project' && onPick(s.id)}
        title={s.tone === 'unclear' ? 'Unclear wording: click to see the item' : 'Confirmed: click to see the item'}
      >
        {text.slice(s.start, s.end)}
      </mark>
    );
    cursor = s.end;
  });
  if (cursor < text.length) parts.push(<span key="tail">{text.slice(cursor)}</span>);
  return <blockquote className="quote-box">{parts}</blockquote>;
}

/* ------------------------------------------------------------------ */
/* Brief item card                                                     */
/* ------------------------------------------------------------------ */

function BriefCard({ item, active, onSelect, onEdit, onReset, onVerify, onDeleteCustom, originalText }) {
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [error, setError] = useState('');
  const quotes = quotesOf(item);
  const edited = item.value !== item.originalValue || item.status !== item.originalStatus;

  const placeholder =
    item.bucket === 'unclear'
      ? 'Leave as is, or type the client’s clarified answer…'
      : item.bucket === 'missing'
        ? 'Not stated by client. Typing here records your assumption.'
        : `${item.label}…`;

  function submitVerify() {
    const p = phrase.trim();
    if (!p) return setError('Paste the exact words from the client’s message.');
    if (!quoteExists(originalText, p)) {
      return setError('Those words are not in the client’s message, so this can’t be confirmed.');
    }
    onVerify(item.id, p);
    setVerifyOpen(false);
    setPhrase('');
    setError('');
  }

  return (
    <div
      id={`item-${item.id}`}
      className={`item item-${item.status} ${active ? 'item-active' : ''}`}
      onClick={() => onSelect(item.id)}
    >
      <div className="item-top">
        <label className="item-label" htmlFor={`in-${item.id}`}>
          {item.label}
        </label>
        <StatusBadge item={item} />
      </div>

      {item.bucket === 'unclear' && item.status !== 'confirmed' && (
        <p className="item-note">
          {quotes[0] ? (
            <>
              Client wrote <q className="q-chip q-unclear">{quotes[0]}</q>. {UNCLEAR_HINTS[item.id] || item.value}
            </>
          ) : (
            UNCLEAR_HINTS[item.id] || item.value || 'Clarification needed from the client.'
          )}
        </p>
      )}
      {item.bucket === 'missing' && item.status !== 'confirmed' && (
        <p className="item-note">{MISSING_HINTS[item.id]}</p>
      )}

      <input
        id={`in-${item.id}`}
        type="text"
        value={item.bucket === 'unclear' && item.status === 'unclear' ? '' : item.value}
        onChange={(e) => onEdit(item.id, e.target.value)}
        placeholder={placeholder}
        className={item.status === 'assumption' ? 'input-assumption' : ''}
      />

      {item.status === 'confirmed' && item.source === 'original' && quotes.length > 0 && (
        <p className="evidence">
          Evidence:{' '}
          {quotes.map((qt) => (
            <q key={qt} className="q-chip q-confirmed">
              {qt}
            </q>
          ))}
        </p>
      )}
      {item.status === 'confirmed' && item.source === 'client' && (
        <p className="evidence">Evidence: the client chose this in the clarification form.</p>
      )}
      {item.status === 'assumption' && (
        <p className="warn-line">
          ⚠ Not in the client’s message. Kept as an assumption (and not counted in the clarity score) until the client
          confirms it.
        </p>
      )}

      <div className="item-actions" onClick={(e) => e.stopPropagation()}>
        {edited && (
          <button type="button" className="link-btn" onClick={() => onReset(item.id)}>
            ↺ Undo edit
          </button>
        )}
        {item.status !== 'confirmed' && (
          <button type="button" className="link-btn" onClick={() => setVerifyOpen((v) => !v)}>
            {verifyOpen ? 'Cancel' : 'The client did say this →'}
          </button>
        )}
        {item.isCustom && onDeleteCustom && (
          <button
            type="button"
            className="link-btn"
            style={{ color: 'var(--bad)' }}
            onClick={() => onDeleteCustom(item.id)}
          >
            Delete
          </button>
        )}
      </div>

      {verifyOpen && (
        <div className="verify" onClick={(e) => e.stopPropagation()}>
          <p className="small muted">
            Paste the exact words from the client’s message. BriefReady checks they are really there.
          </p>
          <div className="verify-row">
            <input
              type="text"
              value={phrase}
              autoFocus
              onChange={(e) => setPhrase(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitVerify()}
              placeholder="e.g. by 20 Dec"
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={submitVerify}>
              Check &amp; confirm
            </button>
          </div>
          {error && <p className="error-line">{error}</p>}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function Freelancer({ user = null, sessionToken = '', onSignOut = null, onOpenAuth = null }) {
  const storageCfg = useRef(getProjectsStorageKey(user)).current;
  const initialStore = useRef(loadSavedProjects(storageCfg)).current;
  const initialProject =
    initialStore?.list?.find((p) => p.id === initialStore.activeId) || initialStore?.list?.[0] || null;

  const [projects, setProjects] = useState(() => {
    if (initialStore?.list?.length) return initialStore.list;
    const starter = analyzeMessage(SAMPLES[0].text);
    return [
      {
        id: 'brief_1',
        rid: makeReplyId(),
        lastAutoReplyAt: 0,
        title: makeBriefTitle(SAMPLES[0].text, starter.projectType),
        score: 0,
        rawInput: SAMPLES[0].text,
        originalText: starter.originalText,
        projectType: starter.projectType,
        customQuestions: [],
        analysisMode: 'rules',
        engineMode: 'ai',
        items: starter.items,
        questionEdits: {},
        followUpDetails: [],
        extraRequests: [],
        approval: null,
        phone: '',
      },
    ];
  });
  const [activeProjectId, setActiveProjectId] = useState(() => initialProject?.id || 'brief_1');

  const startText = initialProject?.originalText ?? SAMPLES[0].text;

  const [rawInput, setRawInput] = useState(initialProject?.rawInput ?? startText);
  const [analysis, setAnalysis] = useState(() => {
    const base = analyzeMessage(startText);
    if (initialProject?.projectType) {
      return {
        ...base,
        projectType: initialProject.projectType,
        activeSlots: initialProject.items?.map(({ id, label, weight }) => ({ id, label, weight })) ?? base.activeSlots,
        customQuestions: initialProject.customQuestions || [],
        mode: initialProject.analysisMode || 'rules',
      };
    }
    return base;
  });
  const [items, setItems] = useState(() => initialProject?.items ?? analysis.items);

  // Smart AI Mode (with automatic Fast Rules fallback) & optional local Gemini API key (BYOK)
  const [engineMode, setEngineMode] = useState(initialProject?.engineMode ?? 'ai');
  const [autoFallbackReason, setAutoFallbackReason] = useState(null);
  const [rid, setRid] = useState(() => initialProject?.rid || makeReplyId());
  const [lastAutoReplyAt, setLastAutoReplyAt] = useState(() => initialProject?.lastAutoReplyAt || 0);
  const [autoListening, setAutoListening] = useState(false);
  const [rightTab, setRightTab] = useState('brief');
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const tabsRef = useRef(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isMergingReply, setIsMergingReply] = useState(false);
  const [aiNotice, setAiNotice] = useState(null);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [localApiKey, setLocalApiKey] = useState(() =>
    typeof localStorage !== 'undefined' ? localStorage.getItem('briefready_gemini_key') || '' : ''
  );
  const [activeId, setActiveId] = useState(null);

  const [questionEdits, setQuestionEdits] = useState(initialProject?.questionEdits ?? {});
  const [lang, setLang] = useState('en');
  const [phone, setPhone] = useState(initialProject?.phone ?? '');
  const [link, setLink] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);

  const [replyInput, setReplyInput] = useState('');
  const [replyNotice, setReplyNotice] = useState(null);
  const [followUpDetails, setFollowUpDetails] = useState(initialProject?.followUpDetails ?? []);
  const [extraRequests, setExtraRequests] = useState(initialProject?.extraRequests ?? []);
  const [extraDecisions, setExtraDecisions] = useState(() => initialProject?.extraDecisions || {});
  const [approval, setApproval] = useState(() => initialProject?.approval || null);
  const [changeRequestInput, setChangeRequestInput] = useState('');

  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 920);
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [customTitle, setCustomTitle] = useState(() => initialProject?.customTitle || null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [addingKind, setAddingKind] = useState(null);
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemValue, setNewItemValue] = useState('');
  const [newItemQuote, setNewItemQuote] = useState('');
  const [newItemError, setNewItemError] = useState('');
  const [cloudSyncMode, setCloudSyncMode] = useState('local');
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  function notify(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  }
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  /* ---------- live analysis while typing (Fast Rules mode only) ---------- */
  useEffect(() => {
    if (engineMode !== 'rules') return undefined;
    if (rawInput === analysis.originalText) return undefined;
    const t = setTimeout(() => applyAnalysis(rawInput), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawInput, engineMode]);

  /* ---------- derived ---------- */
  const statesMap = useMemo(() => Object.fromEntries(items.map((it) => [it.id, it])), [items]);
  const score = useMemo(() => clarity(analysis.activeSlots, statesMap), [analysis.activeSlots, statesMap]);
  const light = trafficLight(score);

  /* ---------- auto-save multi-brief history on this device ---------- */
  useEffect(() => {
    const snapshot = {
      id: activeProjectId,
      rid,
      lastAutoReplyAt,
      customTitle,
      title: customTitle || makeBriefTitle(rawInput, analysis.projectType),
      score,
      updatedAt: Date.now(),
      rawInput,
      originalText: analysis.originalText,
      projectType: analysis.projectType,
      customQuestions: analysis.customQuestions || [],
      analysisMode: analysis.mode || 'rules',
      engineMode,
      items,
      questionEdits,
      followUpDetails,
      extraRequests,
      extraDecisions,
      approval,
      phone,
    };
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === activeProjectId);
      const next = exists
        ? prev.map((p) => (p.id === activeProjectId ? snapshot : p))
        : [snapshot, ...prev].slice(0, 15);
      try {
        localStorage.setItem(storageCfg.projectsKey, JSON.stringify({ activeId: activeProjectId, list: next }));
        if (storageCfg.legacyKey) {
          localStorage.setItem(storageCfg.legacyKey, JSON.stringify(snapshot));
        }
      } catch {
        /* storage unavailable: the app still works without it */
      }
      return next;
    });
  }, [storageCfg, activeProjectId, rid, lastAutoReplyAt, customTitle, score, rawInput, analysis.originalText, analysis.projectType, analysis.customQuestions, analysis.mode, engineMode, items, questionEdits, followUpDetails, extraRequests, extraDecisions, approval, phone]);

  /* ---------- optional cloud brief sync for signed-in accounts ---------- */
  const cloudHydratedRef = useRef(false);
  useEffect(() => {
    if (!user || user.isGuest || !sessionToken || sessionToken === 'local') {
      setCloudSyncMode('local');
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/briefs', {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => null);
        if (cancelled || !data) return;
        setCloudSyncMode(data.mode || 'memory');
        if (Array.isArray(data.list) && data.list.length > 0 && !initialStore?.list?.length) {
          setProjects(data.list);
          const target = data.list.find((p) => p.id === data.activeId) || data.list[0];
          if (target) switchBrief(target);
        }
      } catch {
        /* offline: localStorage continues working */
      } finally {
        cloudHydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, sessionToken]);

  useEffect(() => {
    if (!user || user.isGuest || !sessionToken || sessionToken === 'local') return undefined;
    if (!cloudHydratedRef.current) return undefined;
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/briefs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({ activeId: activeProjectId, list: projects }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.mode) setCloudSyncMode(data.mode);
        }
      } catch {
        /* ignore offline sync errors */
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [projects, activeProjectId, user, sessionToken]);

  const groups = useMemo(
    () => ({
      confirmed: items.filter((it) => it.bucket === 'confirmed'),
      unclear: items.filter((it) => it.bucket === 'unclear'),
      missing: items.filter((it) => it.bucket === 'missing'),
    }),
    [items]
  );
  const assumptionCount = items.filter((it) => it.status === 'assumption').length;

  const picked = useMemo(
    () => pickQuestions(analysis.activeSlots, statesMap, 10),
    [analysis.activeSlots, statesMap]
  );
  const questions = useMemo(() => {
    const baseQs = buildQuestionList(picked, lang, questionEdits);
    const aiQs = (analysis.customQuestions || []).map((q) => {
      const locDefault = q.textMap?.[lang] || q.defaultText;
      const locLabel = q.labelMap?.[lang] || q.label;
      const locOptions = q.optionsMap
        ? q.optionsMap.map((m) => m[lang] || m.en)
        : q.options || [];
      return {
        ...q,
        label: locLabel,
        defaultText: locDefault,
        text: questionEdits[q.id] ?? locDefault,
        options: locOptions,
      };
    });
    return [...baseQs, ...aiQs];
  }, [picked, lang, questionEdits, analysis.customQuestions]);

  const deliverables = useMemo(
    () => buildDeliverables(items, followUpDetails, extraRequests),
    [items, followUpDetails, extraRequests]
  );
  const risks = useMemo(() => findRisks(analysis.projectType, items), [analysis.projectType, items]);

  const revision = useRef(0);
  const pending = rawInput !== analysis.originalText || isAnalyzing;
  const hasMessage = !pending && !!rawInput.trim();

  function invalidate() {
    revision.current++;
    setIsAnalyzing(false);
    setIsMergingReply(false);
    setAiNotice(null);
  }

  function updateRequest(text) {
    invalidate();
    setRawInput(text);
  }
  const pq = analysis.projectType.quote;
  const confirmedCount = items.filter((i) => i.status === 'confirmed').length;

  /* ---------- actions ---------- */
  function applyAnalysis(text, res = analyzeMessage(text), { preserveRid = false } = {}) {
    setAnalysis(res);
    setItems(res.items);
    if (!preserveRid && text !== analysis.originalText) {
      setRid(makeReplyId());
      setLastAutoReplyAt(0);
      setExtraDecisions({});
      setApproval(null);
      setChangeRequestInput('');
    }
    setLink('');
    setActiveId(null);
    setLinkOpen(false);
    setReplyNotice(null);
    setReplyInput('');
    setFollowUpDetails([]);
    setExtraRequests([]);
    setQuestionEdits({});
    setAddingKind(null);
    setNewItemError('');
  }

  async function runSmartAnalyze(text, { forceAi = false } = {}) {
    if (!String(text || '').trim()) {
      applyAnalysis('');
      return;
    }
    if (engineMode === 'rules' && !forceAi) {
      applyAnalysis(text);
      return;
    }
    invalidate();
    const ticket = revision.current;
    setAutoFallbackReason(null);
    setIsAnalyzing(true);
    const slowHintTimer = setTimeout(() => {
      if (ticket === revision.current) {
        setAiNotice({
          type: 'info',
          text: 'Smart AI is taking a moment — will switch automatically to Fast Rules if too slow (>10s).',
        });
      }
    }, 3500);
    try {
      const aiRes = await analyzeWithAI(text, { apiKey: localApiKey });
      clearTimeout(slowHintTimer);
      if (ticket !== revision.current) return;
      setEngineMode('ai');
      setAutoFallbackReason(null);
      applyAnalysis(text, aiRes);
      setAiNotice({
        type: 'ok',
        text: `Analyzed with Smart AI (${aiRes.modelUsed || 'Gemini'}) + Quote-Lock verification.`,
      });
    } catch (err) {
      clearTimeout(slowHintTimer);
      if (ticket !== revision.current) return;
      const reason = err?.message || 'Smart AI failed.';
      setEngineMode('rules');
      setAutoFallbackReason(reason);
      applyAnalysis(text);
      const why = /slow|timed out|abort/i.test(reason)
        ? 'Smart AI was too slow (>10s)'
        : reason;
      setAiNotice({
        type: 'warn',
        text: `${why} — switched automatically to Fast Rules mode.`,
      });
      notify('Smart AI failed/slow — switched to Fast Rules');
    } finally {
      clearTimeout(slowHintTimer);
      if (ticket === revision.current) setIsAnalyzing(false);
    }
  }

  function handleSaveLocalKey(val) {
    setLocalApiKey(val);
    if (typeof localStorage !== 'undefined') {
      if (val.trim()) localStorage.setItem('briefready_gemini_key', val.trim());
      else localStorage.removeItem('briefready_gemini_key');
    }
  }

  function loadText(text) {
    updateRequest(text);
    if (!String(text || '').trim() || engineMode === 'rules') {
      applyAnalysis(text);
    } else {
      runSmartAnalyze(text);
    }
  }

  function editItem(id, newValue) {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        if (!newValue.trim()) {
          return { ...it, value: it.originalStatus === 'unclear' ? it.originalValue : '', status: it.originalStatus };
        }
        const qs = quotesOf(it);
        const supported =
          it.source !== 'unresolved' && qs.length > 0 && stillSupported(it.originalValue, newValue, qs.join(' '));
        if (supported && it.originalStatus === 'confirmed') return { ...it, value: newValue, status: 'confirmed' };
        return { ...it, value: newValue, status: 'assumption' };
      })
    );
  }

  function resetItem(id) {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, value: it.originalValue, status: it.originalStatus } : it))
    );
  }

  function verifyQuote(id, phrase) {
    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? {
              ...it,
              value: phrase,
              originalValue: phrase,
              status: 'confirmed',
              originalStatus: 'confirmed',
              bucket: 'confirmed',
              source: 'original',
              quote: phrase,
              quotes: [phrase],
            }
          : it
      )
    );
    notify('Confirmed: the words were found in the client’s message');
  }

  function switchBrief(proj) {
    invalidate();
    setActiveProjectId(proj.id);
    setCustomTitle(proj.customTitle || null);
    setRenamingId(null);
    setRid(proj.rid || makeReplyId());
    setLastAutoReplyAt(proj.lastAutoReplyAt || 0);
    processedRelayKeysRef.current = new Set();
    setAutoFallbackReason(null);
    setRawInput(proj.rawInput ?? '');
    const base = analyzeMessage(proj.originalText ?? proj.rawInput ?? '');
    setAnalysis({
      ...base,
      projectType: proj.projectType || base.projectType,
      activeSlots: proj.items?.map(({ id, label, weight }) => ({ id, label, weight })) ?? base.activeSlots,
      customQuestions: proj.customQuestions || [],
      mode: proj.analysisMode || 'rules',
    });
    setItems(proj.items ?? base.items);
    setEngineMode(proj.engineMode ?? engineMode);
    setQuestionEdits(proj.questionEdits ?? {});
    setFollowUpDetails(proj.followUpDetails ?? []);
    setExtraRequests(proj.extraRequests ?? []);
    setExtraDecisions(proj.extraDecisions || {});
    setApproval(proj.approval || null);
    setChangeRequestInput('');
    setAddingKind(null);
    setNewItemError('');
    setPhone(proj.phone ?? '');
    setLink('');
    setActiveId(null);
    setReplyNotice(null);
    setReplyInput('');
  }

  function createNewBrief() {
    invalidate();
    const newId = `brief_${Date.now()}`;
    const nextRid = makeReplyId();
    const empty = analyzeMessage('');
    const fresh = {
      id: newId,
      rid: nextRid,
      lastAutoReplyAt: 0,
      customTitle: null,
      title: 'Blank brief',
      score: 0,
      updatedAt: Date.now(),
      rawInput: '',
      originalText: '',
      projectType: empty.projectType,
      customQuestions: [],
      analysisMode: 'rules',
      engineMode,
      items: empty.items,
      questionEdits: {},
      followUpDetails: [],
      extraRequests: [],
      approval: null,
      phone,
    };
    setProjects((prev) => [fresh, ...prev].slice(0, 15));
    setActiveProjectId(newId);
    setCustomTitle(null);
    setRenamingId(null);
    setRid(nextRid);
    setLastAutoReplyAt(0);
    processedRelayKeysRef.current = new Set();
    setAutoFallbackReason(null);
    setRawInput('');
    setAnalysis(empty);
    setItems(empty.items);
    setQuestionEdits({});
    setFollowUpDetails([]);
    setExtraRequests([]);
    setExtraDecisions({});
    setApproval(null);
    setChangeRequestInput('');
    setAddingKind(null);
    setNewItemError('');
    setLink('');
    setActiveId(null);
    setReplyNotice(null);
    setReplyInput('');
  }

  function startRename(proj, e) {
    e?.stopPropagation();
    setRenamingId(proj.id);
    setRenameDraft(proj.customTitle || proj.title || '');
  }

  function commitRename(id) {
    const trimmed = renameDraft.trim().slice(0, 60);
    if (id === activeProjectId) {
      setCustomTitle(trimmed || null);
    }
    setProjects((prev) => {
      const next = prev.map((p) => {
        if (p.id !== id) return p;
        return {
          ...p,
          customTitle: trimmed || null,
          title: trimmed || makeBriefTitle(p.rawInput, p.projectType),
        };
      });
      try {
        localStorage.setItem(storageCfg.projectsKey, JSON.stringify({ activeId: activeProjectId, list: next }));
      } catch {
        /* ignore */
      }
      return next;
    });
    setRenamingId(null);
    notify(trimmed ? `Renamed to "${trimmed}"` : 'Session name reset');
  }

  function deleteBrief(id, e) {
    e.stopPropagation();
    if (renamingId === id) setRenamingId(null);
    if (projects.length <= 1) {
      const newId = `brief_${Date.now()}`;
      const nextRid = makeReplyId();
      const empty = analyzeMessage('');
      const fresh = {
        id: newId,
        rid: nextRid,
        lastAutoReplyAt: 0,
        customTitle: null,
        title: 'Blank brief',
        score: 0,
        updatedAt: Date.now(),
        rawInput: '',
        originalText: '',
        projectType: empty.projectType,
        customQuestions: [],
        analysisMode: 'rules',
        engineMode,
        items: empty.items,
        questionEdits: {},
        followUpDetails: [],
        extraRequests: [],
        extraDecisions: {},
        approval: null,
        phone,
      };
      setProjects([fresh]);
      switchBrief(fresh);
      try {
        localStorage.setItem(storageCfg.projectsKey, JSON.stringify({ activeId: newId, list: [fresh] }));
      } catch {
        /* ignore */
      }
      notify('Client history cleared');
      return;
    }
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (id === activeProjectId && remaining[0]) {
      switchBrief(remaining[0]);
    } else {
      try {
        localStorage.setItem(storageCfg.projectsKey, JSON.stringify({ activeId: activeProjectId, list: remaining }));
      } catch {
        /* ignore */
      }
    }
    notify('Client session deleted');
  }

  const processedRelayKeysRef = useRef(new Set());
  const autoSyncRef = useRef(null);

  function formatApprovalDate(ts = Date.now()) {
    return new Date(ts).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  function applyClientApproval(payload, sourceLabel = '') {
    if (!payload || payload.type !== 'brief_approval') return;
    const approvedDate = payload.approvedDate || formatApprovalDate(payload.approvedAt || Date.now());
    const incomingChanges = Array.isArray(payload.postApprovalChanges) ? payload.postApprovalChanges : [];
    setApproval((prev) => {
      const baseConfirmed =
        prev?.lockedConfirmedItems ||
        [
          ...(pq ? [{ label: 'Project Type', value: analysis.projectType.label }] : []),
          ...items
            .filter((it) => it.status === 'confirmed' && it.value)
            .map((it) => ({ label: it.label, value: it.value })),
        ];
      const baseChecklist =
        prev?.lockedChecklist || [
          ...(pq ? [{ text: analysis.projectType.label, done: true }] : []),
          ...deliverables.confirmedDeliverables.map((d) => ({ text: d.text, done: true })),
          ...deliverables.pendingItems.map((p) => ({ text: `${p.label} (To be confirmed)`, done: false })),
        ];
      const baseExtras =
        prev?.lockedExtras || deliverables.extraApprovals.map((e) => ({ id: e.id, text: e.text }));
      const existingIds = new Set((prev?.postApprovalChanges || []).map((c) => c.id));
      const mergedChanges = [
        ...(prev?.postApprovalChanges || []),
        ...incomingChanges.filter((c) => c && c.text && !existingIds.has(c.id)),
      ];
      return {
        approvedAt: prev?.approvedAt || payload.approvedAt || Date.now(),
        approvedDate: prev?.approvedDate || approvedDate,
        lockedConfirmedItems: baseConfirmed,
        lockedChecklist: baseChecklist,
        lockedExtras: baseExtras,
        extraDecisions: { ...extraDecisions, ...(prev?.extraDecisions || {}), ...(payload.extraDecisions || {}) },
        postApprovalChanges: mergedChanges,
      };
    });
    if (sourceLabel) {
      notify(
        incomingChanges.length > 0
          ? 'New Change after approval received!'
          : `Client approved & locked brief (${approvedDate})!`
      );
    }
  }

  function addPostApprovalChange(rawText) {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    const now = Date.now();
    const entry = {
      id: `chg_${now}_${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      addedAt: now,
      dateLabel: formatApprovalDate(now),
    };
    setApproval((prev) =>
      prev
        ? {
            ...prev,
            postApprovalChanges: [...(prev.postApprovalChanges || []), entry],
          }
        : prev
    );
    setChangeRequestInput('');
    notify('Added under "Change after approval" — locked scope unchanged');
  }

  async function mergeReplyText(rawReplyText, autoSource = '') {
    const incoming = String(rawReplyText ?? '');
    if (autoSource) {
      setReplyInput(incoming);
    }

    const approveTagMatch = incoming.match(/\[BR-APPROVE:([^\]]+)\]/i);
    if (approveTagMatch) {
      applyClientApproval(
        {
          type: 'brief_approval',
          approvedAt: Date.now(),
          approvedDate: approveTagMatch[1].trim(),
          extraDecisions: {},
        },
        autoSource || 'manual'
      );
      setReplyNotice({
        type: 'ok',
        text: `Client approval locked (${approveTagMatch[1].trim()}).`,
      });
      return;
    }

    if (approval && incoming.trim()) {
      if (autoSource && incoming.trim() === String(replyInput || '').trim()) {
        return;
      }
      addPostApprovalChange(incoming.trim());
      setReplyNotice({
        type: 'warn',
        text: 'Brief is already approved and locked — logged this message separately as "Change after approval".',
      });
      return;
    }
    const aiQs = analysis.customQuestions || [];
    const parsedCheck = parseReply(incoming);
    if (parsedCheck.parsed || parsedCheck.extraLines.length > 0) {
      const res = mergeReplyIntoBrief(items, incoming, { aiQuestions: aiQs });
      const before = items.filter((it) => it.status === 'confirmed').length;
      const after = res.items.filter((it) => it.status === 'confirmed').length;
      setItems(res.items);
      setFollowUpDetails(res.followUpDetails);
      setExtraRequests(res.extraRequests);
      if (res.isFallback) {
        setReplyNotice({
          type: 'warn',
          text: 'No [BR:…] code line found, so answers were read from the plain lines. Please check them.',
        });
      } else {
        const prefix = autoSource
          ? `Reply arrived automatically${autoSource}:`
          : 'Reply merged:';
        setReplyNotice({
          type: 'ok',
          text: `${prefix} ${after - before} item(s) moved to Confirmed${
            res.followUpDetails.length ? `, ${res.followUpDetails.length} detail(s) added` : ''
          }${
            res.extraRequests.length ? `, ${res.extraRequests.length} extra request(s) need approval` : ''
          }.`,
        });
      }
      if (autoSource) {
        notify('Client reply received automatically — brief updated!');
      }
      return;
    }

    if (engineMode === 'ai' && incoming.trim()) {
      const ticket = revision.current;
      setIsMergingReply(true);
      try {
        const aiReplyRes = await analyzeWithAI(incoming, { apiKey: localApiKey });
        if (ticket !== revision.current) return;
        const { items: nextItems, matchedCount } = mergeAIExtractedReply(items, incoming, aiReplyRes);
        if (matchedCount > 0) {
          setItems(nextItems);
          setReplyNotice({
            type: 'ok',
            text: `Smart AI extracted ${matchedCount} confirmed answer(s) from the client's reply (quote-verified).`,
          });
          setIsMergingReply(false);
          return;
        }
      } catch {
        if (ticket !== revision.current) return;
        // Fall through to deterministic natural matcher
      } finally {
        if (ticket === revision.current) setIsMergingReply(false);
      }
    }

    const res = mergeReplyIntoBrief(items, incoming, { allowNatural: true });
    if (res.error) {
      setReplyNotice({ type: 'warn', text: res.error });
      return;
    }
    setItems(res.items);
    setFollowUpDetails(res.followUpDetails);
    setExtraRequests(res.extraRequests);
    setReplyNotice({
      type: 'warn',
      text: `Extracted ${res.naturalMatched} confirmed answer(s) from the client's natural reply. Please review.`,
    });
  }

  function mergeReply() {
    return mergeReplyText(replyInput, '');
  }

  autoSyncRef.current = {
    lastAutoReplyAt,
    approval,
    mergeReplyText,
    applyClientApproval,
  };

  useEffect(() => {
    if (!rid) {
      setAutoListening(false);
      return undefined;
    }
    const approveRid = `${rid}_approve`;
    let cancelled = false;

    const deliverIncoming = (incomingText, receivedAt, source) => {
      const trimmed = String(incomingText || '').trim();
      if (!trimmed) return;
      const dedupeKey = `${rid}::${trimmed}`;
      if (processedRelayKeysRef.current.has(dedupeKey)) return;
      const approvedAt = autoSyncRef.current?.approval?.approvedAt;
      if (approvedAt && receivedAt && receivedAt <= approvedAt) {
        processedRelayKeysRef.current.add(dedupeKey);
        return;
      }
      processedRelayKeysRef.current.add(dedupeKey);
      setLastAutoReplyAt(receivedAt || Date.now());
      autoSyncRef.current?.mergeReplyText(trimmed, source);
    };

    const deliverApproval = (incomingText) => {
      const trimmed = String(incomingText || '').trim();
      if (!trimmed) return;
      const dedupeKey = `${approveRid}::${trimmed}`;
      if (processedRelayKeysRef.current.has(dedupeKey)) return;
      processedRelayKeysRef.current.add(dedupeKey);
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed?.type === 'brief_approval') {
          autoSyncRef.current?.applyClientApproval(parsed, 'automatically');
        }
      } catch {
        /* ignore non-JSON */
      }
    };

    try {
      const storedRaw = localStorage.getItem(`briefready_reply_${rid}`);
      if (storedRaw) {
        const parsed = JSON.parse(storedRaw);
        if (parsed?.replyText && (parsed.sentAt || 0) > (autoSyncRef.current?.lastAutoReplyAt || 0)) {
          deliverIncoming(parsed.replyText, parsed.sentAt, ' (from client form)');
        }
      }
      const storedAppr = localStorage.getItem(`briefready_reply_${approveRid}`);
      if (storedAppr) {
        const parsedAppr = JSON.parse(storedAppr);
        if (parsedAppr?.replyText) deliverApproval(parsedAppr.replyText);
      }
    } catch {
      /* ignore */
    }

    let channel = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('briefready-replies');
        channel.onmessage = (e) => {
          const d = e?.data;
          if (cancelled || !d || !d.replyText) return;
          if (d.rid === rid) {
            deliverIncoming(d.replyText, d.sentAt, ' (no pasting needed)');
          } else if (d.rid === approveRid) {
            deliverApproval(d.replyText);
          }
        };
      }
    } catch {
      /* ignore */
    }

    const onStorage = (e) => {
      if (cancelled || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (!parsed?.replyText) return;
        if (e.key === `briefready_reply_${rid}`) {
          deliverIncoming(parsed.replyText, parsed.sentAt, ' (no pasting needed)');
        } else if (e.key === `briefready_reply_${approveRid}`) {
          deliverApproval(parsed.replyText);
        }
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('storage', onStorage);

    const pollRelay = async () => {
      if (cancelled) return;
      try {
        const [resReply, resAppr] = await Promise.all([
          fetch(`/api/reply?rid=${encodeURIComponent(rid)}`),
          fetch(`/api/reply?rid=${encodeURIComponent(approveRid)}`),
        ]);
        if (resReply.ok) {
          const data = await resReply.json().catch(() => null);
          if (!cancelled && data) {
            setAutoListening(true);
            if (data.found && data.replyText) {
              deliverIncoming(data.replyText, data.receivedAt, ' (no pasting needed)');
            }
          }
        }
        if (resAppr.ok) {
          const apprData = await resAppr.json().catch(() => null);
          if (!cancelled && apprData?.found && apprData.replyText) {
            deliverApproval(apprData.replyText);
          }
        }
      } catch {
        /* offline or relay unreachable: local BroadcastChannel/storage still active */
      }
    };

    pollRelay();
    const pollTimer = setInterval(pollRelay, 3500);
    const onFocusOrVis = () => {
      if (document.visibilityState === 'visible') pollRelay();
    };
    window.addEventListener('focus', pollRelay);
    document.addEventListener('visibilitychange', onFocusOrVis);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', pollRelay);
      document.removeEventListener('visibilitychange', onFocusOrVis);
      if (channel) channel.close();
    };
  }, [rid]);

  async function copy(text, msg) {
    const ok = await copyText(text);
    notify(ok ? msg : 'Copy failed. Select the text and copy it manually.');
  }

  const briefArgs = {
    projectType: analysis.projectType,
    originalText: analysis.originalText,
    score,
    light,
    items,
    deliverables,
    questions,
    risks,
    extraDecisions,
    approval,
  };

  function downloadMarkdown() {
    const blob = new Blob([formatBrief({ ...briefArgs, markdown: true })], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'project-brief.md';
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadPdf() {
    if (approval) {
      downloadBriefPdf({
        projectTypeLabel: analysis.projectType.label,
        approvedDate: approval.approvedDate,
        score,
        confirmedItems: approval.lockedConfirmedItems || [],
        checklist: approval.lockedChecklist || [],
        extraItems: (approval.lockedExtras || []).map((ex) => ({
          ...ex,
          decision: approval.extraDecisions?.[ex.id] || 'pending',
        })),
        postApprovalChanges: approval.postApprovalChanges || [],
      });
      notify('Downloaded approved project-brief.pdf');
      return;
    }
    downloadBriefPdf({
      projectTypeLabel: analysis.projectType.label,
      approvedDate: null,
      score,
      confirmedItems: [
        ...(pq ? [{ label: 'Project Type', value: analysis.projectType.label }] : []),
        ...items
          .filter((it) => it.status === 'confirmed' && it.value)
          .map((it) => ({ label: it.label, value: it.value })),
      ],
      checklist: [
        ...(pq ? [{ text: analysis.projectType.label, done: true }] : []),
        ...deliverables.confirmedDeliverables.map((d) => ({ text: d.text, done: true })),
        ...deliverables.pendingItems.map((p) => ({ text: `${p.label} (To be confirmed)`, done: false })),
      ],
      extraItems: deliverables.extraApprovals.map((e) => ({
        id: e.id,
        text: e.text,
        decision: extraDecisions[e.id] || 'pending',
      })),
      postApprovalChanges: [],
    });
    notify('Downloaded project-brief.pdf');
  }

  const approvalUrl = useMemo(() => {
    if (!hasMessage) return '';
    return makeApprovalLink({
      projectTypeLabel: analysis.projectType.label,
      confirmedItems: [
        ...(pq ? [{ label: 'Project Type', value: analysis.projectType.label }] : []),
        ...items
          .filter((it) => it.status === 'confirmed' && it.value)
          .map((it) => ({ label: it.label, value: it.value })),
      ],
      checklist: [
        ...(pq ? [analysis.projectType.label] : []),
        ...deliverables.confirmedDeliverables.map((d) => d.text),
      ],
      extras: deliverables.extraApprovals,
      lang,
      to: phone,
      rid,
    });
  }, [hasMessage, analysis.projectType.label, items, pq, deliverables, lang, phone, rid]);

  const approvalInviteMsg = useMemo(() => {
    if (!approvalUrl) return '';
    return `Hi! Please review and tap Approve on our final project brief:\n\n${approvalUrl}`;
  }, [approvalUrl]);

  const aiQuestionsList = useMemo(
    () =>
      (analysis.customQuestions || []).map((q) => {
        const hasEdit = questionEdits[q.id] !== undefined;
        return {
          ...q,
          text: hasEdit ? questionEdits[q.id] : q.defaultText,
          textMap: hasEdit ? null : q.textMap || null,
        };
      }),
    [analysis.customQuestions, questionEdits]
  );

  const generatedFormUrl = useMemo(() => {
    if (picked.length === 0 && aiQuestionsList.length === 0) return '';
    const quotes = Object.fromEntries(
      picked.filter((p) => p.reason === 'unclear' && p.quote).map((p) => [p.id, p.quote])
    );
    return makeLink(picked.map((p) => p.id), lang, phone, quotes, questionEdits, aiQuestionsList, rid);
  }, [picked, lang, phone, questionEdits, aiQuestionsList, rid]);

  const formInviteMsg = useMemo(
    () => (generatedFormUrl ? formatFormInviteMessage(generatedFormUrl, picked.length + aiQuestionsList.length) : ''),
    [generatedFormUrl, picked.length, aiQuestionsList.length]
  );

  function generateLink() {
    setLink(generatedFormUrl);
  }

  function selectItem(id) {
    setActiveId(id);
    const group = Object.keys(groups).find((key) => groups[key].some((item) => item.id === id));
    if (group) setCollapsedGroups((prev) => ({ ...prev, [group]: false }));
    if (rightTab !== 'all' && rightTab !== 'brief') setRightTab('brief');
    // Wait for the UI to re-render before jumping to the evidence-linked item.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.getElementById(`item-${id}`);
      if (el && !el.contains(document.activeElement)) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }));
  }

  function toggleGroup(key) {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function changeWorkspaceTab(tab) {
    setRightTab(tab);
    const nav = tabsRef.current;
    if (nav && nav.getBoundingClientRect().top < 70) {
      nav.parentElement?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function openAddItem(kind) {
    setAddingKind(kind);
    setNewItemLabel('');
    setNewItemValue('');
    setNewItemQuote('');
    setNewItemError('');
  }

  function submitNewItem(e, forceAssumption = false) {
    if (e?.preventDefault) e.preventDefault();
    const label = newItemLabel.trim();
    const value = newItemValue.trim();
    const quote = newItemQuote.trim();
    if (!label || !value) {
      setNewItemError('Enter both a topic label and the item detail.');
      return;
    }

    const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    if (addingKind === 'confirmed') {
      if (!forceAssumption) {
        if (!quote || !quoteExists(analysis.originalText, quote)) {
          setNewItemError(
            'Quote-Lock: paste exact words from the client request to confirm, or click "Add as Assumption".'
          );
          return;
        }
      }
      const entry = {
        id,
        label,
        weight: 0,
        value,
        originalValue: value,
        status: forceAssumption ? 'assumption' : 'confirmed',
        bucket: 'confirmed',
        originalStatus: forceAssumption ? 'assumption' : 'confirmed',
        source: forceAssumption ? 'unresolved' : 'original',
        quote: forceAssumption ? null : quote,
        quotes: forceAssumption ? [] : [quote],
        isCustom: true,
      };
      setItems((prev) => [...prev, entry]);
      setAddingKind(null);
      setNewItemError('');
      notify(forceAssumption ? `Added assumption: ${label}` : `Added confirmed item: ${label}`);
      return;
    }

    const validQuote = quote && quoteExists(analysis.originalText, quote) ? quote : null;
    const entry = {
      id,
      label,
      weight: 0,
      value,
      originalValue: value,
      status: 'unclear',
      bucket: 'unclear',
      originalStatus: 'unclear',
      source: validQuote ? 'original' : 'unresolved',
      quote: validQuote,
      quotes: validQuote ? [validQuote] : [],
      isCustom: true,
    };
    setItems((prev) => [...prev, entry]);
    setAddingKind(null);
    setNewItemError('');
    notify(`Added unclear item: ${label}`);
  }

  function removeCustomItem(id) {
    setItems((prev) => prev.filter((it) => it.id !== id));
    notify('Custom item removed');
  }

  const sharedCardProps = {
    onSelect: setActiveId,
    onEdit: editItem,
    onReset: resetItem,
    onVerify: verifyQuote,
    onDeleteCustom: removeCustomItem,
    originalText: analysis.originalText,
  };

  const filteredProjects = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        String(p.title || '').toLowerCase().includes(q) ||
        String(p.rawInput || '').toLowerCase().includes(q) ||
        String(p.projectType?.label || '').toLowerCase().includes(q)
    );
  }, [projects, sidebarQuery]);

  /* ---------- render ---------- */
  return (
    <div className={`workspace-shell ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      {sidebarOpen && (
        <aside className="client-sidebar" aria-label="Client briefs sidebar">
          <div className="sidebar-head">
            <div className="sidebar-head-row">
              <span className="sidebar-title">
                {sidebarQuery.trim()
                  ? `Clients (${filteredProjects.length}/${projects.length})`
                  : `Clients (${projects.length})`}
              </span>
              <button
                type="button"
                className="sidebar-close"
                aria-label="Close sidebar"
                title="Close sidebar"
                onClick={() => setSidebarOpen(false)}
              >
                ✕
              </button>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={createNewBrief}>
              + New client brief
            </button>
            <input
              type="text"
              className="sidebar-search"
              value={sidebarQuery}
              onChange={(e) => setSidebarQuery(e.target.value)}
              placeholder="Search clients or briefs…"
              aria-label="Search client briefs"
            />
          </div>

          <div className="sidebar-list" role="list">
            {filteredProjects.length === 0 ? (
              <p className="small muted" style={{ padding: 10 }}>
                No matching client briefs.
              </p>
            ) : (
              filteredProjects.map((p) => (
                <div
                  key={p.id}
                  role="listitem"
                  className={`sidebar-item ${p.id === activeProjectId ? 'on' : ''}`}
                  onClick={() => p.id !== activeProjectId && switchBrief(p)}
                >
                  <div className="sidebar-item-main">
                    {renamingId === p.id ? (
                      <input
                        type="text"
                        className="sidebar-rename-input"
                        value={renameDraft}
                        autoFocus
                        aria-label="Rename client session"
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitRename(p.id);
                          } else if (e.key === 'Escape') {
                            setRenamingId(null);
                          }
                        }}
                        onBlur={() => commitRename(p.id)}
                      />
                    ) : (
                      <div
                        className="sidebar-item-title"
                        onDoubleClick={(e) => startRename(p, e)}
                        title={p.title || 'Untitled brief'}
                      >
                        {p.title || 'Untitled brief'}
                      </div>
                    )}
                    <div className="sidebar-item-meta">
                      <span>{p.projectType?.label || 'Brief'}</span>
                      <span>·</span>
                      <span>{p.score ?? 0}%</span>
                      {p.approval && <span title={`Approved on ${p.approval.approvedDate}`}>· 🔒</span>}
                    </div>
                  </div>
                  <div className="sidebar-actions">
                    <button
                      type="button"
                      className="sidebar-act"
                      title="Rename client session"
                      aria-label={`Rename ${p.title || 'brief'}`}
                      onClick={(e) => startRename(p, e)}
                    >
                      <span aria-hidden="true">✎</span>
                    </button>
                    <button
                      type="button"
                      className="sidebar-del"
                      title={projects.length > 1 ? 'Delete client session' : 'Clear client history'}
                      aria-label={`Delete ${p.title || 'brief'}`}
                      onClick={(e) => deleteBrief(p.id, e)}
                    >
                      <span aria-hidden="true">🗑</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {user && (
            <div className="sidebar-foot">
              <div className="sidebar-user">
                <div className="sidebar-user-info">
                  <span className="account-avatar" aria-hidden="true">
                    {getInitials(user.name)}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="account-name">{user.name}</div>
                    <div className="sidebar-user-email">
                      {user.email || 'Guest session'}
                    </div>
                  </div>
                </div>
                {user.isGuest && onOpenAuth ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onOpenAuth('signin')}
                  >
                    Sign In
                  </button>
                ) : (
                  onSignOut && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={onSignOut}
                    >
                      Sign out
                    </button>
                  )
                )}
              </div>
              <div className="small muted">
                {cloudSyncMode === 'redis'
                  ? '● Cloud DB synced (Redis)'
                  : cloudSyncMode === 'memory'
                    ? '● Browser + session relay'
                    : '● Saved locally in browser'}
              </div>
            </div>
          )}
        </aside>
      )}

    <div className="app">
      <header className="topbar">
        <div className="brand">
          {!sidebarOpen && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Open clients sidebar"
              onClick={() => setSidebarOpen(true)}
            >
              ☰ Clients ({projects.length})
            </button>
          )}
          <div className="brand-mark">BR</div>
          <div>
            <h1>BriefReady</h1>
            <p className="brand-sub">Turn a vague client request into a clear brief. Nothing guessed.</p>
          </div>
        </div>
        <div className="topbar-right">
          <ol className="steps" aria-label="How it works">
            <li><span>1</span>Paste the request</li>
            <li><span>2</span>Review &amp; edit the brief</li>
            <li><span>3</span>Ask the client, then copy</li>
          </ol>
          {user && (
            <div className="account-pill" aria-label="Signed in account">
              <span className="account-avatar" aria-hidden="true">
                {getInitials(user.name)}
              </span>
              <span className="account-name" title={user.email || 'Guest session'}>
                {user.name}
              </span>
              {user.isGuest && onOpenAuth ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onOpenAuth('signin')}
                >
                  Sign In
                </button>
              ) : (
                onSignOut && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={onSignOut}
                  >
                    Sign out
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </header>

      <main className="layout">
        {/* ---------------- LEFT ---------------- */}
        <aside className="left">
          <section className="card">
            <div className="card-head">
              <div className="request-heading"><h2>Client request</h2>{hasMessage && <span className="pill">{analysis.projectType.label}</span>}</div>
              <div className="analysis-mode-bar">
                <button
                  type="button"
                  className={`chip ${engineMode === 'ai' ? 'active' : ''}`}
                  onClick={() => {
                    setEngineMode('ai');
                    setAutoFallbackReason(null);
                    runSmartAnalyze(rawInput, { forceAi: true });
                  }}
                >
                  ✨ Smart AI (Auto)
                </button>
                <button
                  type="button"
                  className={`chip ${engineMode === 'rules' ? 'active' : ''}`}
                  onClick={() => {
                    invalidate();
                    setEngineMode('rules');
                    setAutoFallbackReason(null);
                    applyAnalysis(rawInput);
                  }}
                >
                  {autoFallbackReason && engineMode === 'rules' ? '⚡ Fast Rules (Auto)' : '⚡ Fast Rules'}
                </button>
                <button
                  type="button"
                  className={`chip ${showKeyBox || localApiKey ? 'active' : ''}`}
                  onClick={() => setShowKeyBox((v) => !v)}
                  title="Optional local Gemini API key"
                >
                  ⚙️ {localApiKey ? 'AI Key Saved' : 'AI Key'}
                </button>
              </div>
            </div>
            {showKeyBox && (
              <div style={{ marginBottom: 10, padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong className="small">Optional Local Gemini API Key (BYOK)</strong>
                  <button type="button" className="chip" onClick={() => setShowKeyBox(false)}>Close</button>
                </div>
                <input
                  type="password"
                  value={localApiKey}
                  onChange={(e) => handleSaveLocalKey(e.target.value)}
                  placeholder="Paste Gemini API key for local testing..."
                  style={{ width: '100%' }}
                />
              </div>
            )}
            <textarea
              rows={6}
              value={rawInput}
              onChange={(e) => updateRequest(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) runSmartAnalyze(rawInput);
              }}
              placeholder="Paste the client’s WhatsApp message or email here…"
              aria-label="Client request"
            />
            <div className="input-foot">
              <span className="small muted">{rawInput.length} characters</span>
              <span className="live">
                <i aria-hidden="true" />{' '}
                {engineMode === 'ai'
                  ? 'Smart AI active — auto-switches to Fast Rules if slow (>10s) or offline'
                  : autoFallbackReason
                    ? 'Fast Rules active (auto-switched from Smart AI)'
                    : 'Fast Rules mode — updates as you type'}
              </span>
            </div>
            <div className="row">
              <button
                className="btn btn-primary"
                onClick={() =>
                  runSmartAnalyze(rawInput, { forceAi: engineMode === 'ai' || Boolean(autoFallbackReason) })
                }
                disabled={!rawInput.trim() || isAnalyzing}
              >
                {isAnalyzing ? 'Analyzing with Smart AI…' : 'Create fresh brief'}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setAiNotice(null);
                  setAutoFallbackReason(null);
                  loadText('');
                }}
              >
                Clear
              </button>
            </div>
            {aiNotice && (
              <div
                className="small"
                style={{
                  marginTop: 8,
                  padding: '9px 11px',
                  borderRadius: 8,
                  border: `1px solid ${
                    aiNotice.type === 'warn' ? '#fde68a' : aiNotice.type === 'ok' ? '#bbf7d0' : '#bfdbfe'
                  }`,
                  background:
                    aiNotice.type === 'warn' ? '#fffbeb' : aiNotice.type === 'ok' ? '#f0fdf4' : '#eff6ff',
                  color:
                    aiNotice.type === 'warn' ? '#92400e' : aiNotice.type === 'ok' ? '#166534' : '#1e40af',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span>{aiNotice.text}</span>
                {autoFallbackReason && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setEngineMode('ai');
                      setAutoFallbackReason(null);
                      runSmartAnalyze(rawInput, { forceAi: true });
                    }}
                  >
                    Retry Smart AI
                  </button>
                )}
              </div>
            )}
            <div className="samples">
              <span className="small muted">Try an example:</span>
              {SAMPLES.map((s) => (
                <button key={s.label} className="chip" onClick={() => loadText(s.text)}>
                  {s.label}
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Original request (quoted)</h2>
            </div>
            <HighlightedMessage
              text={rawInput}
              items={pending ? [] : items}
              projectQuote={pending ? null : pq}
              activeId={activeId}
              onPick={selectItem}
            />
            {hasMessage && (
              <div className="legend">
                <span><i className="dot dot-confirmed" /> Confirmed</span>
                <span><i className="dot dot-unclear" /> Unclear</span>
                <span className="muted">Click a highlight to jump to its item</span>
              </div>
            )}
          </section>
        </aside>

        {/* ---------------- RIGHT ---------------- */}
        <div className="right">
          {pending && rawInput.trim() ? (
            <section className="card empty" role="status">
              <h2>{isAnalyzing || engineMode === 'rules' ? 'Updating your brief…' : 'Request changed'}</h2>
              {!isAnalyzing && engineMode === 'ai' && <p>Click “Create fresh brief” to review and copy this request.</p>}
            </section>
          ) : !hasMessage ? (
            <section className="card empty">
              <div className="empty-icon">📝</div>
              <h2>Your brief will appear here</h2>
              <p className="muted">
                Paste a client message on the left, or try an example. BriefReady splits it into what the client
                confirmed, what is unclear, and what is missing.
              </p>
            </section>
          ) : (
            <>
              {/* Summary */}
              <section className={`card summary s-${light}`}>
                <div className="summary-main">
                  <ScoreRing score={score} light={light} />
                  <div className="summary-text">
                    <h2>{VERDICT[light]}</h2>
                    <p className="small muted">
                      {confirmedCount} of {items.length} key decisions confirmed by the client. Your own entries don’t
                      raise the score until the client confirms them.
                    </p>
                    <div className="counts">
                      <span className="badge b-confirmed">{confirmedCount + (pq ? 1 : 0)} confirmed</span>
                      <span className="badge b-unclear">{items.filter((i) => i.status === 'unclear').length} unclear</span>
                      <span className="badge b-missing">{items.filter((i) => i.status === 'missing').length} missing</span>
                      {assumptionCount > 0 && <span className="badge b-assumption">{assumptionCount} assumption</span>}
                    </div>
                  </div>
                  <div className="summary-actions">
                    <button className="btn btn-primary" onClick={() => copy(formatBrief(briefArgs), 'Full brief copied')}>
                      Copy brief
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        copy(
                          formatClientScope({ projectType: analysis.projectType, items, deliverables }),
                          'Client scope summary copied'
                        )
                      }
                    >
                      Copy client scope
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        downloadMarkdown();
                        notify('Downloaded project-brief.md');
                      }}
                    >
                      Download .md
                    </button>
                    <button
                      className={`btn btn-sm ${approval ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={downloadPdf}
                    >
                      Download PDF
                    </button>
                  </div>
                </div>

                {approval && (
                  <div
                    className="notice notice-ok"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                      marginTop: 12,
                    }}
                  >
                    <div>
                      <strong>🔒 Approved on {approval.approvedDate}</strong>
                      <div className="small">
                        Scope is locked. Any new client requests added below are logged separately as &quot;Change after approval&quot;.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={downloadPdf}>
                        Download PDF
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setApproval(null);
                          notify('Scope unlocked for new revision');
                        }}
                      >
                        Unlock
                      </button>
                    </div>
                  </div>
                )}

                {risks.length > 0 && (
                  <div className="risks" role="alert">
                    <strong>Check before agreeing</strong>
                    <ul>
                      {risks.map((r) => (
                        <li key={r.id}>{r.text}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              {approval && (
                <section className="card" aria-label="Final approved list">
                  <SectionHead
                    tone="confirmed"
                    icon="🔒"
                    title={`Final Approval List (Approved on ${approval.approvedDate})`}
                    count={(approval.lockedConfirmedItems || []).length + (approval.lockedExtras || []).length}
                    hint="Exact locked scope approved by the client — preserved untouched even if new changes are requested later."
                  />
                  <div style={{ display: 'grid', gap: 12 }}>
                    <div>
                      <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>
                        Confirmed Requirements
                      </div>
                      <ul className="checklist">
                        {(approval.lockedConfirmedItems || []).map((it, idx) => (
                          <li key={idx} className="ck-done">
                            <span className="ck-box">✓</span>
                            <span>
                              <strong>{it.label}:</strong> {it.value}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {(approval.lockedChecklist || []).length > 0 && (
                      <div>
                        <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>
                          Deliverables Checklist
                        </div>
                        <ul className="checklist">
                          {(approval.lockedChecklist || []).map((d, idx) => (
                            <li key={idx} className={d.done === false ? 'ck-open' : 'ck-done'}>
                              <span className="ck-box">{d.done === false ? '' : '✓'}</span>
                              <span>{d.text}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {(approval.lockedExtras || []).length > 0 && (
                      <div>
                        <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>
                          Extra Requests
                        </div>
                        <ul className="checklist">
                          {(approval.lockedExtras || []).map((ex) => {
                            const dec = approval.extraDecisions?.[ex.id] || extraDecisions[ex.id];
                            return (
                              <li key={ex.id} className={dec === 'approved' ? 'ck-done' : 'ck-extra'}>
                                <span className="ck-box">{dec === 'approved' ? '✓' : dec === 'rejected' ? '✕' : '+'}</span>
                                <span>{ex.text}</span>
                                <span
                                  className={`ck-src ${dec === 'approved' ? '' : 'ck-assume'}`}
                                  style={
                                    dec === 'approved'
                                      ? { color: 'var(--ok)', fontWeight: 600 }
                                      : dec === 'rejected'
                                        ? { color: 'var(--bad)', fontWeight: 600 }
                                        : undefined
                                  }
                                >
                                  {dec === 'approved'
                                    ? 'Approved'
                                    : dec === 'rejected'
                                      ? 'Rejected'
                                      : 'Pending approval'}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Workspace view tabs */}
              <div className="workspace-tabs" ref={tabsRef} role="tablist" aria-label="Brief workspace sections">
                <div className="seg">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === 'brief'}
                    className={rightTab === 'brief' ? 'on' : ''}
                    onClick={() => changeWorkspaceTab('brief')}
                  >
                    Brief ({items.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === 'deliverables'}
                    className={rightTab === 'deliverables' ? 'on' : ''}
                    onClick={() => changeWorkspaceTab('deliverables')}
                  >
                    Checklist ({deliverables.confirmedDeliverables.length + (pq ? 1 : 0)}/{items.length + (pq ? 1 : 0)})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === 'client'}
                    className={rightTab === 'client' ? 'on' : ''}
                    onClick={() => changeWorkspaceTab('client')}
                  >
                    Ask &amp; Reply ({questions.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === 'all'}
                    className={rightTab === 'all' ? 'on' : ''}
                    onClick={() => changeWorkspaceTab('all')}
                  >
                    All
                  </button>
                </div>
              </div>

              {(rightTab === 'all' || rightTab === 'brief') && (
                <>
              {/* Confirmed */}
              <section className="card">
                <SectionHead
                  tone="confirmed"
                  icon="✓"
                  title="Confirmed requirements"
                  count={groups.confirmed.length + (pq ? 1 : 0)}
                  hint="Only things the client actually wrote. Each one shows its evidence."
                collapsed={Boolean(collapsedGroups.confirmed)} controls="requirements-confirmed" onToggle={() => toggleGroup('confirmed')}
                  />
                <div className="requirement-body" id="requirements-confirmed" hidden={Boolean(collapsedGroups.confirmed)}>
                {pq && (
                  <div className="item item-confirmed item-static">
                    <div className="item-top">
                      <span className="item-label">Project type</span>
                      <span className="badge b-confirmed">✓ Client said this</span>
                    </div>
                    <div className="static-value">{analysis.projectType.label}</div>
                    <p className="evidence">
                      Evidence: <q className="q-chip q-confirmed">{pq}</q>
                    </p>
                  </div>
                )}
                {groups.confirmed.map((it) => (
                  <BriefCard key={it.id} item={it} active={activeId === it.id} {...sharedCardProps} />
                ))}
                {groups.confirmed.length === 0 && !pq && (
                  <p className="empty-line">Nothing is confirmed yet. The client’s message is too vague.</p>
                )}
                {addingKind === 'confirmed' ? (
                  <form
                    onSubmit={(e) => submitNewItem(e, false)}
                    style={{
                      marginTop: 10,
                      padding: 12,
                      borderRadius: 10,
                      border: '1px solid var(--border-strong)',
                      background: 'var(--surface-2)',
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <input
                      type="text"
                      value={newItemLabel}
                      onChange={(e) => setNewItemLabel(e.target.value)}
                      placeholder="Label (e.g. Pages, Extra Feature)"
                      autoFocus
                    />
                    <input
                      type="text"
                      value={newItemValue}
                      onChange={(e) => setNewItemValue(e.target.value)}
                      placeholder="Confirmed detail (e.g. 5 pages with contact form)"
                    />
                    <input
                      type="text"
                      value={newItemQuote}
                      onChange={(e) => setNewItemQuote(e.target.value)}
                      placeholder="Exact quote from client message (for Quote-Lock)"
                    />
                    {newItemError && (
                      <div className="small" style={{ color: 'var(--bad)' }}>
                        {newItemError}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="submit" className="btn btn-primary btn-sm">
                        Add confirmed
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => submitNewItem(null, true)}
                      >
                        Add as Assumption
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAddingKind(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="link-btn"
                    style={{ marginTop: 10, fontWeight: 600 }}
                    onClick={() => openAddItem('confirmed')}
                  >
                    + Add confirmed item
                  </button>
                )}
                </div>
              </section>

              {/* Unclear */}
              <section className="card">
                <SectionHead
                  tone="unclear"
                  icon="?"
                  title="Unclear wording"
                  count={groups.unclear.length}
                  hint="The client said something, but it can mean different things."
                  collapsed={Boolean(collapsedGroups.unclear)}
                  controls="requirements-unclear"
                  onToggle={() => toggleGroup('unclear')}
                />
                <div className="requirement-body" id="requirements-unclear" hidden={Boolean(collapsedGroups.unclear)}>
                  {groups.unclear.map((it) => (
                    <BriefCard key={it.id} item={it} active={activeId === it.id} {...sharedCardProps} />
                  ))}
                  {groups.unclear.length === 0 && (
                    <p className="empty-line">No unclear wording flagged yet.</p>
                  )}
                  {addingKind === 'unclear' ? (
                    <form
                      onSubmit={(e) => submitNewItem(e, false)}
                      style={{
                        marginTop: 10,
                        padding: 12,
                        borderRadius: 10,
                        border: '1px solid var(--border-strong)',
                        background: 'var(--surface-2)',
                        display: 'grid',
                        gap: 8,
                      }}
                    >
                      <input
                        type="text"
                        value={newItemLabel}
                        onChange={(e) => setNewItemLabel(e.target.value)}
                        placeholder="Label (e.g. Style, Timeline)"
                        autoFocus
                      />
                      <input
                        type="text"
                        value={newItemValue}
                        onChange={(e) => setNewItemValue(e.target.value)}
                        placeholder="Why is it unclear? (e.g. No concrete color style given)"
                      />
                      <input
                        type="text"
                        value={newItemQuote}
                        onChange={(e) => setNewItemQuote(e.target.value)}
                        placeholder="Optional exact quote from client message"
                      />
                      {newItemError && (
                        <div className="small" style={{ color: 'var(--bad)' }}>
                          {newItemError}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="submit" className="btn btn-primary btn-sm">
                          Add unclear
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAddingKind(null)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="link-btn"
                      style={{ marginTop: 10, fontWeight: 600 }}
                      onClick={() => openAddItem('unclear')}
                    >
                      + Add unclear item
                    </button>
                  )}
                </div>
              </section>

              {/* Missing */}
              {groups.missing.length > 0 && (
                <section className="card">
                  <SectionHead
                    tone="missing"
                    icon="!"
                    title="Missing decisions"
                    count={groups.missing.length}
                    hint="Not mentioned at all. Marked To be confirmed — never filled with a guess."
                  collapsed={Boolean(collapsedGroups.missing)} controls="requirements-missing" onToggle={() => toggleGroup('missing')}
                  />
                <div className="requirement-body" id="requirements-missing" hidden={Boolean(collapsedGroups.missing)}>
                  {groups.missing.map((it) => (
                    <BriefCard key={it.id} item={it} active={activeId === it.id} {...sharedCardProps} />
                  ))}
                </div>
                </section>
              )}
                </>
              )}

              {(rightTab === 'all' || rightTab === 'deliverables') && (
                <>
              {/* Deliverables */}
              <section className="card">
                <SectionHead
                  tone="neutral"
                  icon="☑"
                  title="Deliverables checklist"
                  count={
                    deliverables.confirmedDeliverables.length +
                    deliverables.pendingItems.length +
                    deliverables.extraApprovals.length +
                    (pq ? 1 : 0)
                  }
                  hint="Ticked = confirmed by the client. Empty = To be confirmed."
                />
                <ul className="checklist">
                  {pq && (
                    <li className="ck-done">
                      <span className="ck-box">✓</span>
                      <span>{analysis.projectType.label}</span>
                    </li>
                  )}
                  {deliverables.confirmedDeliverables.map((d) => (
                    <li key={d.id} className="ck-done">
                      <span className="ck-box">✓</span>
                      <span>{d.text}</span>
                      <span className="ck-src">{d.source === 'client' ? 'from reply' : 'from request'}</span>
                    </li>
                  ))}
                  {deliverables.pendingItems.map((p) => (
                    <li key={p.id} className="ck-open">
                      <span className="ck-box" />
                      <span>{p.label}</span>
                      <span className={`ck-src ${p.status === 'assumption' ? 'ck-assume' : ''}`}>
                        {p.status === 'assumption' ? 'assumption, confirm first' : 'To be confirmed'}
                      </span>
                    </li>
                  ))}
                  {deliverables.extraApprovals.map((e) => {
                    const dec = approval?.extraDecisions?.[e.id] || extraDecisions[e.id];
                    return (
                      <li
                        key={e.id}
                        className={dec === 'approved' ? 'ck-done' : 'ck-extra'}
                        style={{ flexWrap: 'wrap', gap: 8 }}
                      >
                        <span className="ck-box">{dec === 'approved' ? '✓' : dec === 'rejected' ? '✕' : '+'}</span>
                        <span style={{ flex: '1 1 160px', textDecoration: dec === 'rejected' ? 'line-through' : 'none', opacity: dec === 'rejected' ? 0.65 : 1 }}>
                          {e.text}
                        </span>
                        {!approval ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className={`btn btn-sm ${dec === 'approved' ? 'btn-wa' : 'btn-ghost'}`}
                              style={{ padding: '3px 9px', fontSize: 12 }}
                              onClick={() => {
                                setExtraDecisions((prev) => ({ ...prev, [e.id]: 'approved' }));
                                notify(`Approved extra request: "${e.text}"`);
                              }}
                            >
                              {dec === 'approved' ? '✓ Approved' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${dec === 'rejected' ? 'btn-primary' : 'btn-ghost'}`}
                              style={{
                                padding: '3px 9px',
                                fontSize: 12,
                                ...(dec === 'rejected' ? { background: 'var(--bad)', borderColor: 'var(--bad)' } : {}),
                              }}
                              onClick={() => {
                                setExtraDecisions((prev) => ({ ...prev, [e.id]: 'rejected' }));
                                notify(`Rejected extra request: "${e.text}"`);
                              }}
                            >
                              {dec === 'rejected' ? '✕ Rejected' : 'Reject'}
                            </button>
                            {dec && (
                              <button
                                type="button"
                                className="link-btn small"
                                onClick={() =>
                                  setExtraDecisions((prev) => {
                                    const next = { ...prev };
                                    delete next[e.id];
                                    return next;
                                  })
                                }
                              >
                                ↺
                              </button>
                            )}
                          </span>
                        ) : (
                          <span
                            className={`ck-src ${dec === 'approved' ? '' : 'ck-assume'}`}
                            style={
                              dec === 'approved'
                                ? { color: 'var(--ok)', fontWeight: 600 }
                                : dec === 'rejected'
                                  ? { color: 'var(--bad)', fontWeight: 600 }
                                  : undefined
                            }
                          >
                            {dec === 'approved'
                              ? 'Approved by client'
                              : dec === 'rejected'
                                ? 'Rejected by client'
                                : 'extra request, needs approval'}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {!approval && approvalUrl && (
                  <div
                    style={{
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>
                      Ready to lock scope? Send Final Brief for Client Approval
                    </div>
                    <div className="row" style={{ marginTop: 0 }}>
                      <a
                        className="btn btn-wa btn-sm"
                        href={waUrl('', approvalInviteMsg)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Send approval on WhatsApp
                      </a>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => copy(approvalUrl, 'Approval link copied')}
                      >
                        Copy approval link
                      </button>
                      <a
                        className="btn btn-ghost btn-sm"
                        href={approvalUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Preview approval ↗
                      </a>
                    </div>
                  </div>
                )}
              </section>

              {approval && (
                <section className="card">
                  <SectionHead
                    tone="unclear"
                    icon="+"
                    title="Change after approval"
                    count={(approval.postApprovalChanges || []).length}
                    hint={`Your brief locked on ${approval.approvedDate} stays untouched. Log any new client requests separately here.`}
                  />
                  {(approval.postApprovalChanges || []).length > 0 && (
                    <ul className="checklist" style={{ marginBottom: 12 }}>
                      {(approval.postApprovalChanges || []).map((chg) => (
                        <li key={chg.id} className="ck-extra">
                          <span className="ck-box">+</span>
                          <span>{chg.text}</span>
                          <span className="ck-src ck-assume">
                            Change after approval · {chg.dateLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addPostApprovalChange(changeRequestInput);
                    }}
                    style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
                  >
                    <input
                      type="text"
                      value={changeRequestInput}
                      onChange={(e) => setChangeRequestInput(e.target.value)}
                      placeholder="Client asked for something new? e.g. blog page bhi chahiye"
                      style={{ flex: '1 1 240px' }}
                    />
                    <button
                      type="submit"
                      className="btn btn-secondary btn-sm"
                      disabled={!changeRequestInput.trim()}
                    >
                      + Log change after approval
                    </button>
                  </form>
                </section>
              )}
                </>
              )}

              {(rightTab === 'all' || rightTab === 'client') && (
                <>
              {/* Questions */}
              <section className="card">
                <SectionHead
                  tone="primary"
                  icon="✉"
                  title="Questions for the client"
                  count={questions.length}
                  hint="Generated from the unclear and missing items. Click any question to reword it."
                />
                {questions.length === 0 ? (
                  <p className="empty-line ok">All key decisions are confirmed. No questions needed.</p>
                ) : (
                  <>
                    <ol className="questions">
                      {questions.map((q) => (
                        <li key={q.id}>
                          <div className="q-top">
                            <span className={`prio prio-${q.priority}`}>
                              {q.isAI ? 'AI tailored' : q.priority === 'must' ? 'Must answer' : 'Good to know'}
                            </span>
                            <span className="small muted">{q.label}</span>
                            {questionEdits[q.id] !== undefined && (
                              <button
                                type="button"
                                className="link-btn"
                                onClick={() =>
                                  setQuestionEdits((prev) => {
                                    const n = { ...prev };
                                    delete n[q.id];
                                    return n;
                                  })
                                }
                              >
                                ↺ Reset
                              </button>
                            )}
                          </div>
                          <textarea
                            className="q-text"
                            rows={1}
                            value={q.text}
                            aria-label={`Question about ${q.label}`}
                            onChange={(e) => setQuestionEdits((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          />
                          <div className="q-options">
                            {q.options.map((o) => (
                              <span key={o} className="opt">
                                {o}
                              </span>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ol>
                    <div className="row">
                      <a
                        className="btn btn-wa"
                        href={waUrl('', formInviteMsg)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Send form on WhatsApp
                      </a>
                      <a
                        className="btn btn-sms"
                        href={smsUrl('', formInviteMsg)}
                      >
                        Send form on SMS
                      </a>
                      <button
                        className="btn btn-primary"
                        onClick={() => copy(generatedFormUrl, 'Form link copied')}
                      >
                        Copy form link
                      </button>
                      <button
                        className="btn btn-ghost"
                        onClick={() => copy(formatQuestionsMessage(questions), 'Questions text copied')}
                      >
                        Copy questions
                      </button>
                      <button className="btn btn-ghost" onClick={() => setLinkOpen((v) => !v)}>
                        {linkOpen ? 'Hide form settings' : 'Form language & preview'}
                      </button>
                    </div>

                    {linkOpen && (
                      <div className="panel">
                        <p className="small muted">
                          The client gets a one-minute tap-to-answer form (in English, Hindi, or Hinglish) with only these
                          questions. When they submit, answers come straight back to this screen automatically — with
                          WhatsApp &amp; SMS always ready as backup.
                        </p>
                        <div className="field">
                          <span className="field-label">Form language</span>
                          <div className="seg">
                            {LANGS.map((l) => (
                              <button
                                key={l.id}
                                type="button"
                                className={lang === l.id ? 'on' : ''}
                                onClick={() => {
                                  setLang(l.id);
                                  setLink('');
                                }}
                              >
                                {l.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <label className="field">
                          <span className="field-label">Your WhatsApp number (optional, with country code)</span>
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => {
                              setPhone(e.target.value);
                              setLink('');
                            }}
                            placeholder="91XXXXXXXXXX"
                          />
                        </label>
                        {generatedFormUrl && (
                          <div className="link-box">
                            <code>{generatedFormUrl}</code>
                            <div className="row">
                              <button className="btn btn-ghost btn-sm" onClick={() => copy(generatedFormUrl, 'Form link copied')}>
                                Copy link
                              </button>
                              <a className="btn btn-ghost btn-sm" href={generatedFormUrl} target="_blank" rel="noreferrer">
                                Preview form ↗
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>

              {/* Reply */}
              <section className="card">
                <SectionHead
                  tone="neutral"
                  icon="↩"
                  title="Client replied? Update the brief"
                  count={null}
                  hint="Answers submitted from the client form arrive here automatically. You can also paste any WhatsApp or SMS reply below."
                />
                {rid && (
                  <div className="small muted" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: autoListening ? '#16a34a' : '#2563eb',
                      }}
                    />
                    <span>
                      Listening automatically for client form submissions{autoListening ? ' (cloud relay active)' : ' (browser sync active)'}
                    </span>
                  </div>
                )}
                <textarea
                  rows={3}
                  value={replyInput}
                  onChange={(e) => setReplyInput(e.target.value)}
                  placeholder="Paste the client’s reply here (it ends with a [BR:…] line)…"
                  aria-label="Client reply"
                />
                <div className="row">
                  <button className="btn btn-primary" onClick={mergeReply} disabled={!replyInput.trim() || isMergingReply}>
                    {isMergingReply ? 'Extracting reply…' : 'Update brief'}
                  </button>
                </div>
                {replyNotice && <div className={`notice notice-${replyNotice.type}`}>{replyNotice.text}</div>}
              </section>
                </>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="foot small muted">
        {engineMode === 'ai'
          ? 'Smart AI mode uses Google Gemini (gemini-3.5-flash-lite with Flash/Hydrogen fallback) via /api/analyze and automatically switches to offline Fast Rules if slow (>10s) or unavailable; form replies sync automatically via /api/reply.'
          : 'Fast Rules mode runs 100% locally in your browser with zero external AI calls; form replies can sync automatically via /api/reply or work manually offline.'}
      </footer>

      <div className={`toast ${toast ? 'show' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
    </div>
  );
}
