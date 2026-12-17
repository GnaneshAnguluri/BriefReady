import React, { useEffect, useState } from 'react';
import { continueAsGuest, signIn, signUp } from '../engine/auth.js';

export default function AuthPage({ initialMode = 'signin', onAuthSuccess, onBackToGuest = null }) {
  const [mode, setMode] = useState(initialMode === 'signup' ? 'signup' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode === 'signup' ? 'signup' : 'signin');
    setError('');
  }, [initialMode]);

  function switchMode(next) {
    setMode(next);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const session =
        mode === 'signup'
          ? await signUp({ name, email, password, confirmPassword })
          : await signIn({ email, password });
      onAuthSuccess?.(session);
    } catch (err) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleGuest() {
    if (onBackToGuest) {
      onBackToGuest();
      return;
    }
    const session = continueAsGuest();
    onAuthSuccess?.(session);
  }

  const isSignUp = mode === 'signup';

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <section className="auth-intro">
          <div className="brand" style={{ marginBottom: 18 }}>
            <div className="brand-mark">BR</div>
            <div>
              <h1>BriefReady</h1>
              <p className="brand-sub">Don&apos;t guess the brief. Clarify it.</p>
            </div>
          </div>

          <h2 className="auth-headline">
            Turn vague client messages into verified, sign-off-ready project briefs.
          </h2>
          <p className="auth-copy">
            Sign in to keep your client briefs organized in your own workspace, send trilingual clarification links, and receive answers automatically.
          </p>

          <ul className="auth-points">
            <li>
              <strong>Quote-Locked Facts</strong>
              <span>Every confirmed decision links straight back to the client&apos;s exact words.</span>
            </li>
            <li>
              <strong>Automatic Client Replies</strong>
              <span>Clients answer in English, Hindi, or Hinglish — answers return straight to your brief.</span>
            </li>
            <li>
              <strong>Smart AI + Fast Rules Fallback</strong>
              <span>AI extracts nuances and automatically falls back to offline rules if slow or disconnected.</span>
            </li>
          </ul>
        </section>

        <section className="card auth-card" aria-label="Account authentication">
          <div className="seg auth-tabs" role="tablist" aria-label="Choose authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isSignUp}
              className={!isSignUp ? 'on' : ''}
              onClick={() => switchMode('signin')}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignUp}
              className={isSignUp ? 'on' : ''}
              onClick={() => switchMode('signup')}
            >
              Sign Up
            </button>
          </div>

          <h2 className="auth-card-title">
            {isSignUp ? 'Create your freelancer account' : 'Welcome back'}
          </h2>
          <p className="small muted" style={{ marginBottom: 16 }}>
            {isSignUp
              ? 'Save briefs under your own workspace across sessions.'
              : 'Sign in with your email and password to open your briefs.'}
          </p>

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            {isSignUp && (
              <label className="field">
                <span className="field-label">Full name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Gnanesh"
                  autoComplete="name"
                  required
                />
              </label>
            )}

            <label className="field">
              <span className="field-label">Email address</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@studio.com"
                autoComplete="email"
                required
              />
            </label>

            <label className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="field-label">Password</span>
                <button
                  type="button"
                  className="link-btn small"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignUp ? 'At least 6 characters' : 'Enter your password'}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                required
              />
            </label>

            {isSignUp && (
              <label className="field">
                <span className="field-label">Confirm password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  required
                />
              </label>
            )}

            {error && (
              <div className="notice notice-warn" role="alert" style={{ marginTop: 2 }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: 4 }}
            >
              {loading
                ? isSignUp
                  ? 'Creating account…'
                  : 'Signing in…'
                : isSignUp
                  ? 'Create Account'
                  : 'Sign In to Workspace'}
            </button>
          </form>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={handleGuest}
            style={{ minHeight: 44 }}
          >
            {onBackToGuest ? 'Back to Guest Workspace' : 'Continue as Guest (Quick Demo)'}
          </button>
          <p className="small muted" style={{ textAlign: 'center', marginTop: 8 }}>
            Clients opening a <code>#form=</code> link never need to sign in.
          </p>

          <p className="small" style={{ textAlign: 'center', marginTop: 14, color: 'var(--text-2)' }}>
            {isSignUp ? 'Already have an account?' : 'New to BriefReady?'}{' '}
            <button
              type="button"
              className="link-btn"
              onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}
            >
              {isSignUp ? 'Sign In' : 'Create an account'}
            </button>
          </p>
        </section>
      </div>
    </div>
  );
}
