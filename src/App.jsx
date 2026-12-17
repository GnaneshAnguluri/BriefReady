import React, { useEffect, useState } from 'react';
import { readLink } from './engine/link.js';
import Freelancer from './pages/Freelancer.jsx';
import ClientForm from './pages/ClientForm.jsx';

export default function App() {
  const [route, setRoute] = useState(() => readLink());

  useEffect(() => {
    const onHashChange = () => setRoute(readLink());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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

  return <Freelancer />;
}
