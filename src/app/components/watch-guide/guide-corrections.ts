import { elapsedMs, validateCorrections } from '../../services/watch-guide-contract';
import type { GuideCorrection, LiveWindow, ReservedSlot } from '../../services/watch-guide.models';

export interface CorrectionSnapshot {
  corrections: GuideCorrection[];
  serverTime: string;
  operatorHalted?: boolean;
}

type Identity = ReservedSlot & { airingId: string; programId: string };
const id = (slot: Identity) => slot.airingId.toLowerCase();
const original = (c: GuideCorrection) => ({ startsAt: c.originalStartsAt, endsAt: c.originalEndsAt });
const sameBounds = (a: ReservedSlot, b: ReservedSlot) =>
  elapsedMs(a.startsAt, b.startsAt) === 0 && elapsedMs(a.endsAt, b.endsAt) === 0;
const sameIdentity = (a: Identity, b: Identity) => id(a) === id(b) && a.programId.toLowerCase() === b.programId.toLowerCase();
function sameChange(a: GuideCorrection, b: GuideCorrection): boolean {
  return a.version === b.version && sameIdentity(a, b) && sameBounds(a, b) && sameBounds(original(a), original(b));
}

export function overlaps(a: ReservedSlot, b: ReservedSlot): boolean {
  return elapsedMs(a.startsAt, b.endsAt) > 0 && elapsedMs(b.startsAt, a.endsAt) > 0;
}

function requireMatch(condition: boolean): void {
  if (!condition) throw new Error('The schedule changes could not be reconciled.');
}

// Only Junes knows when an edit was committed. An earlier poll can prove an
// owner was already on air. A later clock crossing alone cannot prove that.
export interface KnownReservation {
  owner: LiveWindow;
  claimed: boolean;
  backup: boolean;
}

/** A guide supplies the entire outstanding history, never a delta. No media is stored here. */
export class GuideCorrections {
  private readonly byAiring = new Map<string, GuideCorrection[]>();
  readonly changes: GuideCorrection[] = [];
  readonly final: GuideCorrection[];
  readonly halted: boolean;
  readonly serverTime: string;

  constructor(gameId: number, snapshot: CorrectionSnapshot, previous?: GuideCorrections,
              known: KnownReservation[] = []) {
    const { serverTime, corrections, operatorHalted } = snapshot;
    validateCorrections(corrections, gameId);
    requireMatch(elapsedMs(serverTime, serverTime) === 0);
    requireMatch(operatorHalted === undefined || typeof operatorHalted === 'boolean');
    this.serverTime = serverTime;
    this.halted = operatorHalted === true;
    const ordered = [...corrections].sort((a, b) => a.version - b.version || id(a).localeCompare(id(b)));
    for (const change of ordered) {
      const key = id(change);
      const chain = this.byAiring.get(key) ?? [];
      const prior = chain.at(-1);
      if (prior?.version === change.version) {
        requireMatch(sameChange(prior, change));
        continue;
      }
      if (prior) requireMatch(sameIdentity(prior, change) && sameBounds(prior, original(change)));
      const entry = Object.freeze({ ...change });
      chain.push(entry);
      this.byAiring.set(key, chain);
      this.changes.push(entry);
    }
    this.final = [...this.byAiring.values()].map(chain => chain.at(-1)!);
    if (previous) {
      const age = elapsedMs(previous.serverTime, serverTime);
      requireMatch(age >= 0);
      // A different airing from the same transaction can expire independently.
      for (const [key, chain] of previous.byAiring) {
        const next = this.byAiring.get(key);
        if (!next && !chain.some(c => elapsedMs(serverTime, c.originalEndsAt) > 0 ||
            elapsedMs(serverTime, c.endsAt) > 0)) continue;
        requireMatch(!!next && chain.every((c, i) => !!next[i] && sameChange(c, next[i])));
      }
      const highest = previous.changes.at(-1)?.version ?? 0;
      for (const change of this.changes) {
        if (change.version > highest) continue;
        requireMatch(previous.byAiring.get(id(change))?.some(c => sameChange(c, change)) === true);
      }
      if (age === 0) requireMatch(this.halted === previous.halted &&
        this.changes.length === previous.changes.length && this.changes.every((c, i) => sameChange(c, previous.changes[i])));
    }

    // Reconstruct the per-game schedule before the first transaction, then
    // validate after each complete version. A swap can overlap halfway through.
    const positions = new Map<string, ReservedSlot>();
    for (const [key, chain] of this.byAiring) positions.set(key, original(chain[0]));
    for (const { owner, claimed, backup } of known) {
      const key = id(owner), chain = this.byAiring.get(key);
      if (!chain) {
        positions.set(key, owner);
        continue;
      }
      requireMatch(this.project(owner) !== null);
      const last = previous?.byAiring.get(key)?.at(-1);
      // If the week was ahead of the guide we may already know the new bounds.
      if (last && !sameBounds(last, owner)) requireMatch(sameBounds(chain.at(-1)!, owner));
      for (const change of chain) {
        if (change.version <= (last?.version ?? 0)) continue;
        const active = previous && elapsedMs(change.originalStartsAt, previous.serverTime) >= 0;
        if (active || claimed || backup) {
          requireMatch(!backup && elapsedMs(change.originalStartsAt, change.startsAt) === 0 &&
            elapsedMs(change.originalEndsAt, change.endsAt) > 0);
        }
      }
    }
    for (const [i, change] of this.changes.entries()) {
      positions.set(id(change), change);
      if (this.changes[i + 1]?.version === change.version) continue;
      const sorted = [...positions.values()].sort((a, b) => elapsedMs(b.startsAt, a.startsAt));
      requireMatch(sorted.every((slot, j) => !j || !overlaps(sorted[j - 1], slot)));
    }
  }

  get snapshot(): CorrectionSnapshot {
    return { serverTime: this.serverTime, corrections: this.changes, operatorHalted: this.halted };
  }

  // A stale week or saved lock can match the original, an intermediate
  // step, or the result. Only the validated cumulative chain can retime it.
  project(owner: LiveWindow): LiveWindow | null {
    const chain = this.byAiring.get(id(owner));
    if (!chain) return this.final.some(c => overlaps(c, owner)) ? null : owner;
    const last = chain.at(-1)!;
    if (!sameIdentity(owner, last)) return null;
    if (sameBounds(owner, last)) return owner;
    if (!chain.some(c => sameBounds(owner, original(c)))) return null;
    return Object.freeze({ ...owner, startsAt: last.startsAt, endsAt: last.endsAt });
  }

  // No title or playback source can be inferred from correction fields alone.
  agrees(window: LiveWindow | null | undefined): boolean {
    if (window && this.project(window) !== window) return false;
    const active = this.final.find(c => elapsedMs(c.startsAt, this.serverTime) >= 0 && elapsedMs(this.serverTime, c.endsAt) > 0);
    return !active || (!!window && sameIdentity(active, window));
  }
}
