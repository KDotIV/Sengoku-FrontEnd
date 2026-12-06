import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { BracketSnapshot, snapshotStates } from '../../services/bracket-snapshot.models';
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
  readonly groups = computed(() => pathGroups(this.snapshot()));
  readonly cards = computed(() => new Map(this.snapshot().players.map(player => [player.startggPlayerId, player])));
  readonly player = computed(() => this.cards().get(this.snapshot().startggPlayerId));
  readonly state = computed(() => snapshotStates[this.snapshot().state] ?? { label: 'State unavailable', description: 'Check the saved snapshot again.' });
}
