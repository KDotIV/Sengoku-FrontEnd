import { Component, ChangeDetectionStrategy, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EventLocationService, AddressEventResult } from '../../services/event-location.service';
import { finalize, Subscription } from 'rxjs';
import { getTournamentCardHeader } from './tournament-games';
import { apiErrorMessage } from '../../shared/api-error';
import { repeatGuardMs } from '../../shared/public-reads';
import { GAME_CATALOGUE } from '../../shared/game-catalogue';

@Component({
  selector: 'app-tournament-finder',
  imports: [CommonModule, FormsModule],
  standalone: true,
  templateUrl: './tournament-finder.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./tournament-finder.component.css']
})
export class TournamentFinderComponent implements OnDestroy {
  private pending?: Subscription;
  private lastSearch?: { key: string; started: number };
  title = 'Tournament Finder';
  zipcode: string = '';
  events: AddressEventResult[] = [];
  selectedGames: number[] = [];
  searchRadius: string[] = ['local'];
  readonly availableGames = GAME_CATALOGUE;
  currentPriorities = [
    { value: 'local', name: 'Local'},
    { value: 'default', name: 'Regional'},
    { value: 'national', name: "National (Inactive)"}
  ];
  errorMessage: string = '';
  constructor(private eventLocationService: EventLocationService) { }

  loading: boolean = false;

  ngOnDestroy(): void { this.pending?.unsubscribe(); }

  toggleGameSelection(gameId: number, event: Event) {
    const inputElement = event.target as HTMLInputElement;
    const isChecked = inputElement.checked;

    if (isChecked) {
      this.selectedGames = [...new Set([...this.selectedGames, gameId])];
    } else {
      this.selectedGames = this.selectedGames.filter(id => id !== gameId);
    }
  }
  clearAllGames() {
    this.selectedGames = [];
  }
  searchEvents(): void {
    // Ignore repeat clicks without delaying a changed search or clearing its results.
    const key = JSON.stringify([this.zipcode, [...this.selectedGames].sort((a, b) => a - b), this.searchRadius]);
    const started = performance.now();
    if (this.lastSearch?.key === key && (this.loading || started - this.lastSearch.started < repeatGuardMs)) return;

    this.pending?.unsubscribe();
    this.events = [];
    if (!/^\d{5}$/.test(this.zipcode)) {
      this.lastSearch = undefined;
      this.errorMessage = 'Please enter a valid 5-digit zipcode.';
      return;
    }
    this.lastSearch = { key, started };
    this.errorMessage = '';
    this.loading = true;

    this.pending = this.eventLocationService.queryEventsByLocation(this.zipcode, this.selectedGames, this.searchRadius)
      .pipe(finalize(() => this.loading = false)).subscribe({
        next: data => {
          this.events = data;
          if (!data.length) this.errorMessage = 'No Events found for the given zipcode.';
        },
        error: error => this.errorMessage = apiErrorMessage(error, 'Failed to load events. Please try again later.')
      });
  }

  getTournamentCardStyle(event: AddressEventResult) {
    const card = getTournamentCardHeader(event, this.selectedGames);

    return card.image ? { '--event-card-image': `url("${card.image}")` } : {};
  }

  getTournamentCardClass(event: AddressEventResult): string {
    return getTournamentCardHeader(event, this.selectedGames).className;
  }

  getTournamentCardLabel(event: AddressEventResult): string {
    return getTournamentCardHeader(event, this.selectedGames).name;
  }
}
