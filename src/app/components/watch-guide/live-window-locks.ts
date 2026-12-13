import { readChannelGuide } from '../../services/watch-guide-contract';
import { ChannelGuide, GuideProvider, isPlaybackId, LiveWindow } from '../../services/watch-guide.models';
import { validateLiveWindow } from '../../services/watch-week-contract';
import { easternDate, easternMidnight } from '../../shared/programming-date';

interface Source { provider: GuideProvider; key: string; }
interface Lock { owner: LiveWindow; source?: Source; }

function sameOwner(a: LiveWindow, b: LiveWindow): boolean {
  return a.kind === b.kind && a.airingId === b.airingId && a.programId === b.programId &&
    a.title === b.title && Date.parse(a.startsAt) === Date.parse(b.startsAt) &&
    Date.parse(a.endsAt) === Date.parse(b.endsAt);
}

/** Session locks can veto a replacement. Only a fresh, validated guide can supply media. */
export class LiveWindowLocks {
  private readonly storageKey: string;
  private restored = false;
  private locks: Lock[] = [];
  private owners: readonly LiveWindow[] = [];

  constructor(private readonly gameId: number) {
    this.storageKey = 'battleledger.watch-guide.live-windows.' + gameId;
  }

  get windows(): readonly LiveWindow[] { return this.owners; }

  remember(now: number, windows: readonly LiveWindow[]): boolean {
    if (!Number.isFinite(now) || now < 0) return false;
    const tomorrow = easternMidnight(easternDate(now) + 86_400_000);
    const retained = this.locks.filter(lock => Date.parse(lock.owner.endsAt) > now);
    let changed = retained.length !== this.locks.length;
    const add = (value: unknown, source?: Source) => {
      try { validateLiveWindow(value, now); } catch { return; }
      const { airingId, programId, title, startsAt, endsAt } = value;
      const from = Date.parse(startsAt), to = Date.parse(endsAt);
      if (from >= tomorrow || retained.some(({ owner }) =>
        owner.airingId.toLowerCase() === airingId.toLowerCase() ||
        (Date.parse(owner.startsAt) < to && from < Date.parse(owner.endsAt)))) return;
      // Copy only public scheduling fields, never references into a mutable response.
      const owner = Object.freeze({ airingId, programId, title, startsAt, endsAt, kind: 'plannedLive' as const });
      retained.push({ owner, source });
      changed = true;
    };

    // The browser's wall clock cannot decide which saved entries belong to today.
    const restoring = !this.restored;
    if (restoring) {
      this.restored = true;
      for (const entry of this.restore()) add(entry.owner, entry.source);
    }
    for (const owner of windows) add(owner);
    if (changed) {
      this.locks = retained.sort((a, b) => Date.parse(a.owner.startsAt) - Date.parse(b.owner.startsAt));
      this.owners = Object.freeze(this.locks.map(lock => lock.owner));
    }
    if (changed || restoring) this.save();
    return changed;
  }

  accepts(owner: LiveWindow, guide: ChannelGuide): boolean {
    const lock = this.locks.find(entry => sameOwner(entry.owner, owner));
    if (!lock || !guide.liveWindow || !sameOwner(lock.owner, guide.liveWindow)) return false;
    try { readChannelGuide(guide, this.gameId); } catch { return false; }
    if (Date.parse(guide.serverTime) < Date.parse(owner.startsAt)) return false;
    if (guide.kind === 'reserved') return true;
    if (guide.kind !== 'live' || guide.live.length !== 1) return false;
    const { provider, key } = guide.live[0];
    if (lock.source) return lock.source.provider === provider && lock.source.key === key;
    lock.source = { provider, key };
    this.save();
    return true;
  }

  private restore(): Lock[] {
    try {
      const raw = sessionStorage.getItem(this.storageKey);
      if (!raw || raw.length > 512_000) return [];
      const saved: unknown = JSON.parse(raw);
      if (!Array.isArray(saved) || saved.length > 512) return [];
      const entries: Lock[] = [];
      for (const entry of saved) {
        if (!entry?.owner) continue;
        if (entry.source === undefined) entries.push({ owner: entry.owner });
        else if (entry.source && isPlaybackId(entry.source.provider, entry.source.key, 'live')) {
          const { provider, key } = entry.source;
          entries.push({ owner: entry.owner, source: { provider, key } });
        }
      }
      return entries;
    } catch { return []; }
  }

  private save(): void {
    try {
      if (this.locks.length) sessionStorage.setItem(this.storageKey, JSON.stringify(this.locks));
      else sessionStorage.removeItem(this.storageKey);
    } catch { /* Storage is optional. Preserve locks in memory. */ }
  }
}
