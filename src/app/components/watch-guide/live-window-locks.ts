import { elapsedMs, readChannelGuide } from '../../services/watch-guide-contract';
import { ChannelGuide, GuideProvider, isPlaybackId, LiveWindow, MissedStart } from '../../services/watch-guide.models';
import { validateLiveWindow } from '../../services/watch-week-contract';
import { easternDate, easternMidnight } from '../../shared/programming-date';
import { CorrectionSnapshot, GuideCorrections, overlaps } from './guide-corrections';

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
  private readonly correctionKey: string;
  private corrections?: GuideCorrections;
  private restored = false;
  private locks: Lock[] = [];
  private owners: readonly LiveWindow[] = [];
  // Junes can batch both viewers' pending GETs into one response. A peer
  // message may arrive first. Allow that local GET to confirm it once.
  private readonly awaitingLocal = new WeakSet<Progress>();

  constructor(private readonly gameId: number) {
    this.storageKey = 'battleledger.watch-guide.live-windows.' + gameId;
    this.correctionKey = 'battleledger.watch-guide.corrections.' + gameId;
  }

  get windows(): readonly LiveWindow[] { return this.owners; }
  get edits(): GuideCorrections | undefined { return this.corrections; }

  // Reconcile the full snapshot before replacing any lock. A bad link cannot
  // partially release a program or drop a pinned original or backup.
  reconcile(guide: ChannelGuide): boolean {
    this.load();
    if (!guide.corrections && !this.corrections && !guide.operatorHalted) return true;
    if (!guide.corrections && (this.corrections?.changes.length || this.corrections?.halted)) return false;
    try {
      const snapshot = { corrections: guide.corrections ?? [], serverTime: guide.serverTime,
        operatorHalted: guide.operatorHalted };
      // A sleeping tab can miss two adjacent moves. The earlier airing's
      // chain may already have expired, so its old bounds cannot veto the
      // surviving move. Keep pins with returned links, including extensions
      // at the old end. Only a fresh guide can retire these locks.
      const linked = new Set(snapshot.corrections.map(change => change.airingId.toLowerCase()));
      const retained = linked.size ? this.locks.filter(({ owner }) =>
        elapsedMs(guide.serverTime, owner.endsAt) > 0 || linked.has(owner.airingId.toLowerCase()) ||
        owner.airingId.toLowerCase() === guide.liveWindow?.airingId.toLowerCase()) : this.locks;
      const result = this.prepare(snapshot, retained, guide);
      if (!result.agrees(guide.liveWindow)) return false;
      const window = guide.liveWindow;
      // Corrections can describe more than the guide's one current/next
      // reservation. A replay may not cross any of the corrected windows.
      for (const change of result.final) {
        if (elapsedMs(guide.serverTime, change.endsAt) <= 0) continue;
        if (guide.missedStart?.selection === 'backup-replay' && window?.airingId === change.airingId) continue;
        if (guide.slots.some(slot => overlaps(slot, change))) return false;
        if (guide.nextTransitionAt && elapsedMs(guide.serverTime, change.startsAt) > 0 &&
            elapsedMs(change.startsAt, guide.nextTransitionAt) > 0) return false;
      }
      const owners = retained.map(lock => result.project(lock.owner)!);
      if (window && owners.some(owner =>
        (owner.airingId.toLowerCase() === window.airingId.toLowerCase() || overlaps(owner, window)) &&
        !sameOwner(owner, window))) return false;
      this.apply(result, retained);
      return true;
    } catch { return false; }
  }

  private prepare(snapshot: CorrectionSnapshot, locks: Lock[], guide?: ChannelGuide): GuideCorrections {
    return new GuideCorrections(this.gameId, snapshot, this.corrections, locks.map(lock => {
      // A viewer can miss both a reclaim and the subsequent extension while
      // hidden. Only its own guide can identify that new original decision.
      const reclaim = guide?.missedStart?.revision === 3 && !!lock.progress &&
        guide.missedStart.airingId === lock.owner.airingId && elapsedMs(lock.progress.since, guide.missedStart.since) === 0;
      return { owner: lock.owner, claimed: !!lock.source || lock.progress?.revision === 3,
        backup: !!lock.progress && lock.progress.revision < 3 && !reclaim };
    }));
  }

  private apply(result: GuideCorrections, locks: Lock[]): void {
    const hadRestrictions = this.corrections?.halted || this.corrections?.changes.length;
    this.corrections = result;
    if (result.changes.length) {
      this.locks = locks.map(lock => ({ ...lock, owner: result.project(lock.owner)! }))
        .sort((a, b) => elapsedMs(b.owner.startsAt, a.owner.startsAt));
      this.owners = Object.freeze(this.locks.map(lock => lock.owner));
    }
    if (hadRestrictions || result.halted || result.changes.length) this.save();
  }

  private load(): void {
    if (this.restored) return;
    this.restored = true;
    try {
      const raw = sessionStorage.getItem(this.correctionKey);
      if (raw && raw.length <= 64_000) this.corrections = new GuideCorrections(this.gameId, JSON.parse(raw));
    } catch { /* Ignore malformed public metadata, never use it to authorize a player. */ }
    for (const entry of this.restore()) {
      const owner = this.corrections ? this.corrections.project(entry.owner) : entry.owner;
      if (owner && !this.locks.some(lock => lock.owner.airingId === owner.airingId || overlaps(lock.owner, owner))) {
        this.locks.push({ ...entry, owner: Object.freeze(owner) });
      }
    }
    this.owners = Object.freeze(this.locks.map(lock => lock.owner));
  }

  remember(now: number, windows: readonly LiveWindow[]): boolean {
    if (!Number.isFinite(now) || now < 0) return false;
    const restoring = !this.restored;
    this.load();
    const tomorrow = easternMidnight(easternDate(now) + 86_400_000);
    // Stop playing at the local deadline, but retain pins until a fresh guide
    // confirms the end. An extension can arrive on the boundary read itself.
    const confirmed = this.corrections ? Math.min(now, Date.parse(this.corrections.serverTime)) : now;
    const retained = this.locks.filter(lock => Date.parse(lock.owner.endsAt) > confirmed);
    let changed = retained.length !== this.locks.length || (restoring && retained.length > 0);
    for (const value of windows) {
      try { validateLiveWindow(value, 0); } catch { continue; }
      const corrected = this.corrections ? this.corrections.project(value) : value;
      if (!corrected || Date.parse(corrected.endsAt) <= now) continue;
      const { airingId, programId, title, startsAt, endsAt } = corrected;
      if ((Date.parse(startsAt) >= tomorrow && !this.corrections?.final.some(c => c.airingId === airingId)) ||
          retained.some(({ owner }) => owner.airingId.toLowerCase() === airingId.toLowerCase() ||
            overlaps(owner, corrected))) continue;
      // Copy only public scheduling fields, never references into a mutable response.
      const owner = Object.freeze({ airingId, programId, title, startsAt, endsAt, kind: 'plannedLive' as const });
      retained.push({ owner });
      changed = true;
    }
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
    if (raw && typeof raw === 'object' && 'corrections' in raw) {
      this.load();
      try {
        const result = this.prepare(raw as CorrectionSnapshot, this.locks);
        if (!result.changes.length && !result.halted) return false;
        this.apply(result, this.locks);
        return true;
      } catch { return false; }
    }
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
      if (this.corrections && (this.locks.length || this.corrections.changes.length || this.corrections.halted)) {
        sessionStorage.setItem(this.correctionKey, JSON.stringify(this.corrections.snapshot));
      } else sessionStorage.removeItem(this.correctionKey);
      if (this.locks.length) sessionStorage.setItem(this.storageKey, JSON.stringify(this.locks));
      else sessionStorage.removeItem(this.storageKey);
    } catch { /* Storage is optional. Preserve locks in memory. */ }
  }
}
