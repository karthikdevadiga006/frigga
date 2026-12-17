import { createContext, useContext, useState } from 'react';

const RESPONDERS = [
  { label: 'Aarav Sharma (L1)', name: 'Aarav Sharma' },
  { label: 'Diya Nair (L2)', name: 'Diya Nair' },
  { label: 'Rohan Verma (L3)', name: 'Rohan Verma' },
];

const ResponderContext = createContext(null);

export function ResponderProvider({ children }) {
  const [actor, setActor] = useState(RESPONDERS[0].name);

  return (
    <ResponderContext.Provider value={{ actor, setActor, responders: RESPONDERS }}>
      {children}
    </ResponderContext.Provider>
  );
}

export function useResponder() {
  const ctx = useContext(ResponderContext);
  if (!ctx) {
    throw new Error('useResponder must be used inside ResponderProvider');
  }
  return ctx;
}
