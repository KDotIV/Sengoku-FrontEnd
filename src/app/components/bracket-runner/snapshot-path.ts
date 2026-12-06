import { BracketPathEntry, BracketSnapshot } from '../../services/bracket-snapshot.models';

export function poolLabel(name: string | null, id: number | null = null): string {
  const label = name?.trim();
  return label ? (/^pool\b/i.test(label) ? label : `Pool ${label}`) : id == null ? 'Pool awaiting assignment' : `Pool ${id}`;
}

export interface SnapshotPathGroup { step: number | null; entries: BracketPathEntry[]; }
export function pathGroups(snapshot: BracketSnapshot): SnapshotPathGroup[] {
  const groups = new Map<number | null, BracketPathEntry[]>();
  for (const entry of snapshot.path) {
    if (entry.playerLink === snapshot.startggPlayerId) continue;
    const entries = groups.get(entry.pathStep) ?? [];
    if (!entries.some(item => item.playerLink === entry.playerLink && item.pathSetId === entry.pathSetId)) entries.push(entry);
    groups.set(entry.pathStep, entries);
  }
  return [...groups].sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity)).map(([step, entries]) => ({ step, entries }));
}

export function opponentContext(snapshot: BracketSnapshot, group: SnapshotPathGroup, current: boolean): string {
  if (!current) return 'Opponent in this capture';
  if (!['Scheduled', 'Active'].includes(snapshot.state)) return 'Path opponent';
  const first = pathGroups(snapshot).find(item => item.step !== null);
  if (group.step !== null && first?.step === group.step) {
    // Count distinct entrants, not duplicate set records. Alternatives are never a confirmed matchup.
    return new Set(group.entries.map(entry => entry.playerLink)).size === 1 ? 'Next opponent' : 'Possible next opponent';
  }
  return snapshot.bracketType === 'ROUND_ROBIN' ? 'Scheduled opponent' : 'Possible later opponent';
}
