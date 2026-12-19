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
      <div className="auth-shell auth-shell-simple">
        <div className="auth-brand-top">
          <div className="brand-mark">BR</div>
          <div>
            <h1>BriefReady</h1>
            <p className="brand-sub">Don&apos;t guess the brief. Clarify it.</p>
          </div>
        </div>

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

          <h2 className="auth-card-title" style={{ marginBottom: 14 }}>
            {isSignUp ? 'Create account' : 'Welcome back'}
          </h2>

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            {isSignUp && (
              <label className="field">
                <span className="field-label">Full name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                  required
                />
              </label>
            )}

            <label className="field">
              <span className="field-label">Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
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
                placeholder={isSignUp ? 'Min 6 characters' : 'Password'}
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
                  placeholder="Re-enter password"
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
                  ? 'Creating…'
                  : 'Signing in…'
                : isSignUp
                  ? 'Create Account'
                  : 'Sign In'}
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
            {onBackToGuest ? 'Back to Guest' : 'Continue as Guest'}
          </button>

          <p className="small" style={{ textAlign: 'center', marginTop: 14, color: 'var(--text-2)' }}>
            {isSignUp ? 'Have an account?' : 'New here?'}{' '}
            <button
              type="button"
              className="link-btn"
              onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}
            >
              {isSignUp ? 'Sign In' : 'Sign Up'}
            </button>
          </p>
        </section>

        <p className="small muted" style={{ textAlign: 'center' }}>
          Clients opening a shared link never need to log in.
        </p>
      </div>
    </div>
  );
}
