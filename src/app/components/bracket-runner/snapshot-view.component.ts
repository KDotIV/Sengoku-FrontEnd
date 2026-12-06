import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { BracketPlayedSet, BracketSnapshot, snapshotStates, terminalSnapshot } from '../../services/bracket-snapshot.models';
import { parseUtcDate } from '../../shared/utc-date';
import { startggEventUrl } from '../../shared/startgg-url';
import { PlayerCardComponent } from './player-card.component';
import { opponentContext, pathGroups } from './snapshot-path';

export function poolLabel(name: string | null, id: number | null = null): string {
  const label = name?.trim();
  return label ? (/^pool\b/i.test(label) ? label : `Pool ${label}`) : id == null ? 'Pool awaiting assignment' : `Pool ${id}`;
}

@Component({
  selector: 'app-bracket-snapshot',
  imports: [DatePipe, PlayerCardComponent],
  templateUrl: './snapshot-view.component.html',
  styleUrl: './snapshot-view.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SnapshotViewComponent {
  readonly snapshot = input.required<BracketSnapshot>();
  readonly current = input(true);
  readonly utc = parseUtcDate;
  readonly eventUrl = startggEventUrl;
  readonly poolLabel = poolLabel;
  readonly context = opponentContext;
  readonly groups = computed(() => terminalSnapshot(this.snapshot()) ? [] : pathGroups(this.snapshot()));
  readonly history = computed(() => this.snapshot().playedSetsStatus === 'Complete' ? this.snapshot().playedSets ?? [] : null);
  readonly wins = computed(() => this.history()?.filter(set => set.result === 'Win').length ?? 0);
  readonly losses = computed(() => this.history()?.filter(set => set.result === 'Loss').length ?? 0);
  readonly unresolved = computed(() => this.history()?.filter(set => set.result === 'Unresolved').length ?? 0);
  readonly playedOpponents = computed(() => [...new Map((this.history() ?? []).map(set => [set.opponentStartggPlayerId, set])).values()]);
  readonly cards = computed(() => new Map(this.snapshot().players.map(player => [player.startggPlayerId, player])));
  readonly player = computed(() => this.cards().get(this.snapshot().startggPlayerId));
  readonly state = computed(() => snapshotStates[this.snapshot().state] ?? { label: 'State unavailable', description: 'Check the saved snapshot again.' });

  setUrl(set: BracketPlayedSet): string | null {
    const event = this.eventUrl(this.snapshot().eventSlug);
    return event && /^[1-9]\d*$/.test(set.setId) ? `${event}/set/${set.setId}` : null;
  }
}
