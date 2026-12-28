import { useEffect, useState } from 'react';

type InstallEvent = Event & { prompt: () => Promise<unknown> };
let saved: InstallEvent | null = null;
const listeners = new Set<() => void>();
const changed = (event: InstallEvent | null) => { saved = event; listeners.forEach(run => run()); };

// The browser offers this once, early on, so it has to be kept for later.
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); changed(event as InstallEvent); });
window.addEventListener('appinstalled', () => changed(null));

// The install action, or null when this browser has no install button to offer.
export function useInstall() {
  const [event, setEvent] = useState(saved);
  useEffect(() => { const update = () => setEvent(saved); listeners.add(update); return () => { listeners.delete(update); }; }, []);
  return event && (() => event.prompt().then(() => changed(null)));
}
