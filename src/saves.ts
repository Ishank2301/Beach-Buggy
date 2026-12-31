import type { SavedProgress } from './game/types';

export type Profile = SavedProgress & { revision: number };
export type Problem = { message: string; retry: boolean } | null;
const keys = ['totalCoins', 'wins', 'bestTime', 'selectedBuggy'] as const;
const labels = ['Coins', 'Wins', 'Best time', 'Buggy'];

async function request(options: RequestInit) {
  const response = await fetch('/api/progress', {
    ...options, cache: 'no-store', signal: AbortSignal.timeout(12000),
  });
  if (!response.ok && response.status !== 409) throw new Error('Save unavailable');
  return response;
}

// Each snapshot includes all rewards to date. Never replay a reward as a delta.
export function createSaves(initial: Profile, notify: (p: Problem) => void, send = request) {
  let confirmed = initial;
  let pending: SavedProgress | undefined;
  let uncertain: SavedProgress | undefined;
  let paused = false;
  let locked = false;
  let writing = false;
  let erasing = false;

  async function reconcile(target: SavedProgress, conflict: boolean) {
    const response = await send({ method: 'GET' });
    const latest: Profile = await response.json();
    if (!Number.isSafeInteger(latest.revision)) throw new Error();
    const different = keys.filter(key => latest[key] !== target[key]);
    if (!conflict && latest.revision === confirmed.revision + 1 && !different.length) {
      confirmed = latest;
      uncertain = undefined;
      if (pending === target) pending = undefined;
      return;
    }
    const unchanged = latest.revision === confirmed.revision &&
      keys.every(key => latest[key] === confirmed[key]);
    if (!conflict && unchanged) {
      uncertain = undefined;
      return;
    }
    locked = true;
    const details = different.map(key =>
      labels[keys.indexOf(key)] + ': ' + (target[key] ?? '—') + ' → ' + (latest[key] ?? '—')
    ).join(' · ');
    notify({message: 'Saving paused. This tab → saved garage (revision ' +
      latest.revision + '). ' + (details || 'Revision changed.') +
      ' Reload to use the saved version, or keep racing without saving.', retry:false});
  }

  async function flush() {
    if (writing || erasing || paused || locked) return;
    writing = true;
    try {
      while (pending && !locked && !erasing) {
        if (uncertain) {
          await reconcile(uncertain, false);
          if (locked || !pending || erasing) break;
        }
        const target = pending;
        uncertain = target;
        const response = await send({method:'PUT', keepalive:true,
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...target, revision:confirmed.revision})});
        if (response.status === 409) {
          // Keep the queue frozen even if the conflict read also fails.
          locked = true;
          await reconcile(target, true);
          break;
        }
        const {revision} = await response.json();
        if (revision !== confirmed.revision + 1) throw new Error();
        confirmed = {...target,revision};
        uncertain = undefined;
        if (pending === target) pending = undefined;
      }
      if (!locked) notify(null);
    } catch {
      paused = true;
      notify(locked ? {message:'Saving paused. A newer garage exists. Reload when connected.',retry:false}
        : {message:'Progress unconfirmed. Keep racing or check your save again.',retry:true});
    } finally {
      writing = false;
    }
  }
  return {
    save(value: SavedProgress) { pending = {...value}; return flush(); },
    retry() { paused = false; return flush(); },
    async erase() {
      if (writing || erasing) return false;
      erasing = true;
      try {
        const response = await send({method:'DELETE', headers:{'If-Match':String(confirmed.revision)}});
        if (!response.ok) { locked = true; erasing = false; return false; }
        return true;
      } catch {
        locked = true;
        erasing = false;
        return false;
      }
    },
  };
}
