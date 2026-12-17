import React, { useEffect, useState } from 'react';
import { readLink } from './engine/link.js';
import { getCurrentSession, signOut } from './engine/auth.js';
import Freelancer from './pages/Freelancer.jsx';
import ClientForm from './pages/ClientForm.jsx';
import ApprovalPage from './pages/ApprovalPage.jsx';
import AuthPage from './pages/AuthPage.jsx';

function readAuthHash() {
  if (typeof window === 'undefined') return null;
  const h = window.location.hash.replace(/^#/, '').toLowerCase();
  return h === 'signup' || h === 'signin' ? h : null;
}

export default function App() {
  const [route, setRoute] = useState(() => readLink());
  const [session, setSession] = useState(() => getCurrentSession());
  const [authMode, setAuthMode] = useState(() => readAuthHash() || 'signin');
  const [switchingAccount, setSwitchingAccount] = useState(false);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(readLink());
      const hashAuth = readAuthHash();
      if (hashAuth) {
        setAuthMode(hashAuth);
        setSwitchingAccount(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Client clarification & approval links never require a login.
  if (route.isApproval) {
    return (
      <ApprovalPage
        initialLang={route.lang}
        to={route.to}
        rid={route.rid}
        approvalPayload={route.approvalPayload}
      />
    );
  }

  if (route.isForm) {
    return (
      <ClientForm
        ids={route.ids}
        initialLang={route.lang}
        to={route.to}
        rid={route.rid}
        quotes={route.quotes}
        customPrompts={route.customPrompts}
        aiQuestions={route.aiQuestions}
      />
    );
  }

  if (!session || switchingAccount) {
    return (
      <AuthPage
        initialMode={authMode}
        onAuthSuccess={(nextSession) => {
          setSession(nextSession);
          setSwitchingAccount(false);
          if (readAuthHash()) {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }}
        onBackToGuest={
          session?.user?.isGuest
            ? () => {
                setSwitchingAccount(false);
                if (readAuthHash()) {
                  window.history.replaceState(null, '', window.location.pathname + window.location.search);
                }
              }
            : null
        }
      />
    );
  }

  return (
    <Freelancer
      key={session.user.id}
      user={session.user}
      sessionToken={session.token || ''}
      onSignOut={() => {
        signOut();
        setSession(null);
        setSwitchingAccount(false);
        setAuthMode('signin');
      }}
      onOpenAuth={(mode = 'signin') => {
        setAuthMode(mode);
        setSwitchingAccount(true);
      }}
    />
  );
}
