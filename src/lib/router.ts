import { createElement, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { currentPath, withBase } from './site';

const changed = 'gamersify:navigate';

function subscribe(notify: () => void) {
  window.addEventListener('popstate', notify);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener('popstate', notify);
    window.removeEventListener(changed, notify);
  };
}

export function usePath() {
  return useSyncExternalStore(subscribe, currentPath, currentPath);
}

// One choice kept in the address, such as ?month=2026-12, so the page can be shared as it is.
export function useSearch(name: string): [string, (value: string) => void] {
  const read = () => new URLSearchParams(window.location.search).get(name) ?? '';
  const value = useSyncExternalStore(subscribe, read, () => '');
  const set = (next: string) => {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set(name, next);
    else url.searchParams.delete(name);
    window.history.replaceState({}, '', url);
    window.dispatchEvent(new Event(changed));
  };
  return [value, set];
}

export function navigate(to: string, { replace = false } = {}) {
  const go = () => {
    if (to !== currentPath() + window.location.search) window.history[replace ? 'replaceState' : 'pushState']({}, '', withBase(to));
    window.dispatchEvent(new Event(changed));
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  // Fade between pages where the browser can.
  if (!('startViewTransition' in document) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
  document.startViewTransition(go);
}

// A real link, so it can be shared, copied or opened in a new tab.
export function Link({ to, onClick, ...rest }: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  return createElement('a', {
    ...rest,
    href: withBase(to),
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event);
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(to);
    },
  });
}
