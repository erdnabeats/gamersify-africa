import { useSyncExternalStore } from 'react';

// Followed teams are kept on this device, so nobody needs an account to follow a team.
const KEY = 'gamersify_followed_teams';
const CHANGED = 'gamersify-follow-changed';

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener('storage', onChange);
  };
}

const read = () => localStorage.getItem(KEY) ?? '';

export function useFollowedTeams() {
  const saved = useSyncExternalStore(subscribe, read, read);
  const ids = saved.split(',').filter(Boolean);
  const toggle = (id: string) => {
    const next = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
    localStorage.setItem(KEY, next.join(','));
    window.dispatchEvent(new Event(CHANGED));
  };
  return { ids, isFollowed: (id: string | null) => Boolean(id && ids.includes(id)), toggle };
}
