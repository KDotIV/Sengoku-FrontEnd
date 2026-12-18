import { elapsedMs, readChannelGuide } from '../../services/watch-guide-contract';
import { ChannelGuide, GuideProvider, isPlaybackId, LiveWindow, MissedStart } from '../../services/watch-guide.models';
import { validateLiveWindow } from '../../services/watch-week-contract';
import { easternDate, easternMidnight } from '../../shared/programming-date';

interface Source { provider: GuideProvider; key: string; broadcasterId?: string; }
interface Backup extends Source { broadcasterId: string; sessionId: string; }
interface Progress {
  revision: MissedStart['revision'];
  since: string;
  serverTime: string;
  standby: boolean;
  backup?: Backup;
}
interface Lock { owner: LiveWindow; source?: Source; progress?: Progress; }

function matches(pin: Source, next: Source): boolean {
  return pin.provider === next.provider && pin.key === next.key &&
    (!pin.broadcasterId || pin.broadcasterId === next.broadcasterId);
}

// Only retain public identifiers that can rule out a stale or competing guide.
// A restored record or a message from the other window can never start a player.
function readLock(raw: unknown): Lock | null {
  const entry = raw as Lock;
  try {
    validateLiveWindow(entry.owner, 0);
    const { airingId, programId, title, startsAt, endsAt } = entry.owner;
    const lock: Lock = { owner: { airingId, programId, title, startsAt, endsAt, kind: 'plannedLive' } };
    if (entry.source !== undefined) {
      const { provider, key, broadcasterId } = entry.source;
      if (!isPlaybackId(provider, key, 'live') ||
          (broadcasterId !== undefined && typeof broadcasterId !== 'string')) return null;
      lock.source = { provider, key, broadcasterId };
    }
    if (entry.progress !== undefined) {
      const { revision, since, serverTime, standby, backup } = entry.progress;
      if (![1, 2, 3].includes(revision) || typeof standby !== 'boolean' ||
          elapsedMs(startsAt, since) < 300_000 || elapsedMs(since, serverTime) < 0 ||
          elapsedMs(serverTime, endsAt) <= 0 || (revision < 3 && lock.source) ||
          (revision === 3 && !standby && !lock.source?.broadcasterId) ||
          (revision === 2 && !standby && !backup)) return null;
      lock.progress = { revision, since, serverTime, standby };
      if (backup !== undefined) {
        const { provider, key, broadcasterId, sessionId } = backup;
        if (revision !== 2 || !isPlaybackId(provider, key, 'live') ||
            typeof broadcasterId !== 'string' || !broadcasterId || typeof sessionId !== 'string' || !sessionId) return null;
        lock.progress.backup = { provider, key, broadcasterId, sessionId };
      }
    }
    return lock;
  } catch { return null; }
}

function advance(lock: Lock, next: Progress, original?: Source, confirmingBatch = false): boolean {
  const prior = lock.progress;
  if (prior) {
    const elapsed = elapsedMs(prior.serverTime, next.serverTime);
    if (elapsedMs(prior.since, next.since) !== 0 || next.revision < prior.revision || elapsed < 0) return false;
    if (next.revision === prior.revision && elapsed === 0 &&
        (!confirmingBatch || prior.standby !== next.standby)) return false;
  }
  if (lock.source && (next.revision < 3 || (original && !matches(lock.source, original)))) return false;
  if (next.revision === 2 && prior?.backup) {
    if (next.backup && (!matches(prior.backup, next.backup) || prior.backup.sessionId !== next.backup.sessionId)) return false;
    next.backup = prior.backup;
  }
  if (original) lock.source = original;
  lock.progress = next;
  return true;
}

function sameOwner(a: LiveWindow, b: LiveWindow): boolean {
  return a.kind === b.kind && a.airingId === b.airingId && a.programId === b.programId &&
    a.title === b.title && elapsedMs(a.startsAt, b.startsAt) === 0 && elapsedMs(a.endsAt, b.endsAt) === 0;
}

/** Session locks can veto a replacement. Only a fresh, validated guide can supply media. */
export class LiveWindowLocks {
  private readonly storageKey: string;
  private restored = false;
  private locks: Lock[] = [];
  private owners: readonly LiveWindow[] = [];
  // Junes can batch both viewers' pending GETs into one response. A peer
  // message may arrive first. Allow that local GET to confirm it once.
  private readonly awaitingLocal = new WeakSet<Progress>();

  constructor(private readonly gameId: number) {
    this.storageKey = 'battleledger.watch-guide.live-windows.' + gameId;
  }

  get windows(): readonly LiveWindow[] { return this.owners; }

  remember(now: number, windows: readonly LiveWindow[]): boolean {
    if (!Number.isFinite(now) || now < 0) return false;
    const tomorrow = easternMidnight(easternDate(now) + 86_400_000);
    const retained = this.locks.filter(lock => Date.parse(lock.owner.endsAt) > now);
    let changed = retained.length !== this.locks.length;
    const add = (value: unknown, source?: Source, progress?: Progress) => {
      try { validateLiveWindow(value, now); } catch { return; }
      const { airingId, programId, title, startsAt, endsAt } = value;
      const from = Date.parse(startsAt), to = Date.parse(endsAt);
      if (from >= tomorrow || retained.some(({ owner }) =>
        owner.airingId.toLowerCase() === airingId.toLowerCase() ||
        (Date.parse(owner.startsAt) < to && from < Date.parse(owner.endsAt)))) return;
      // Copy only public scheduling fields, never references into a mutable response.
      const owner = Object.freeze({ airingId, programId, title, startsAt, endsAt, kind: 'plannedLive' as const });
      retained.push({ owner, source, progress });
      changed = true;
    };

    // The browser's wall clock cannot decide which saved entries belong to today.
    const restoring = !this.restored;
    if (restoring) {
      this.restored = true;
      for (const entry of this.restore()) add(entry.owner, entry.source, entry.progress);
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
    if (guide.missedStart) {
      const { revision, since } = guide.missedStart;
      const progress: Progress = { revision, since, serverTime: guide.serverTime, standby: guide.kind === 'reserved' };
      let original: Source | undefined;
      if (guide.kind === 'live') {
        const { provider, key, sessionId, broadcasterId } = guide.live[0];
        if (!broadcasterId) return false;
        if (revision === 2) progress.backup = { provider, key, sessionId, broadcasterId };
        else original = { provider, key, broadcasterId };
      }
      const confirmingBatch = lock.progress && this.awaitingLocal.has(lock.progress);
      if (!advance(lock, progress, original, confirmingBatch)) return false;
      this.save();
      return true;
    }
    if (lock.progress) return false;
    if (guide.kind === 'reserved') return true;
    if (guide.kind !== 'live' || guide.live.length !== 1) return false;
    const { provider, key } = guide.live[0];
    if (lock.source) return lock.source.provider === provider && lock.source.key === key;
    lock.source = { provider, key };
    this.save();
    return true;
  }

  restriction(owner: LiveWindow): Lock | undefined {
    return this.locks.find(lock => lock.owner === owner && lock.progress);
  }

  // Main and pop-out start with cloned session storage, then diverge. Merge
  // restrictions only for the exact program on the paired channel.
  merge(raw: unknown, now: number, inFlight: boolean): boolean {
    const next = readLock(raw);
    if (!next?.progress) return false;
    // A hidden opener may not have seen this airing at all. Protect the
    // interval without advancing the receiving player's playback clock.
    this.remember(now < 0 ? Date.parse(next.progress.serverTime) : now, [next.owner]);
    const lock = this.locks.find(item => sameOwner(item.owner, next.owner));
    if (!lock || !advance(lock, next.progress, next.source)) return false;
    if (inFlight) this.awaitingLocal.add(next.progress);
    this.save();
    return true;
  }

  private restore(): Lock[] {
    try {
      const raw = sessionStorage.getItem(this.storageKey);
      if (!raw || raw.length > 512_000) return [];
      const saved: unknown = JSON.parse(raw);
      if (!Array.isArray(saved) || saved.length > 512) return [];
      return saved.map(readLock).filter(entry => entry !== null);
    } catch { return []; }
  }

  private save(): void {
    try {
      if (this.locks.length) sessionStorage.setItem(this.storageKey, JSON.stringify(this.locks));
      else sessionStorage.removeItem(this.storageKey);
    } catch { /* Storage is optional. Preserve locks in memory. */ }
  }
}
