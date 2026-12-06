import { ChangeDetectionStrategy, Component, inject, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { timeout } from 'rxjs';
import { FeedsService } from '../../../services/feeds.service';
import { CreateEventFeedRequest, EventFeedDefinition, EventFeedOptions, FeedSchedule } from '../../../services/feeds.models';
import { AdminEditor } from './admin-editor';
import { AdminReviewComponent } from './admin-review.component';
import { feedValidation } from './admin-validation';

@Component({
  selector: 'app-admin-feed-editor', imports: [FormsModule, AdminReviewComponent],
  templateUrl: './admin-feed-editor.component.html', styleUrl: './admin-form.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class AdminFeedEditorComponent extends AdminEditor<CreateEventFeedRequest, EventFeedDefinition> {
  @Input({ required: true }) options!: EventFeedOptions;
  private readonly feeds = inject(FeedsService);
  draft = this.empty();
  deleteConfirmation = false;
  protected empty(): CreateEventFeedRequest {
    return { name: '', enabled: false, cooldownHours: 5, providers: ['Discord'], schedule: { mode: 'OnInsert' }, filter: {
      gameIds: [], regionIds: [], states: [], city: null, attendance: 'InPerson', lookAheadDays: 14,
      minimumEntrants: 0, registrationOpenOnly: true, maxEvents: 10
    } };
  }
  protected read() { return this.feeds.listDefinitions(); }
  protected copy(item: EventFeedDefinition): CreateEventFeedRequest {
    const { id, createdByUserId, version, ...draft } = item;
    return structuredClone(draft);
  }
  protected write() {
    const request = { ...this.draft, name: this.draft.name.trim() };
    return this.selected ? this.feeds.updateDefinition(this.selected.id, { ...request, expectedVersion: this.selected.version })
      : this.feeds.createDefinition(request);
  }
  validate(): string { return feedValidation(this.draft, this.options); }
  override select(item: EventFeedDefinition): void { if (this.canWrite) this.deleteConfirmation = false; super.select(item); }
  override startNew(): void { if (this.canWrite) this.deleteConfirmation = false; super.startNew(); }
  setMode(mode: FeedSchedule['mode']): void {
    this.draft.schedule = mode === 'Daily' ? { mode, utcTime: '12:00' } : mode === 'Interval'
      ? { mode, intervalHours: this.options.schedules.find(s => s.id === mode)?.defaultIntervalHours ?? 6 } : { mode };
  }
  get states(): string { return (this.draft.filter.states ?? []).join(', '); }
  set states(text: string) { this.draft.filter.states = [...new Set(text.split(',').map(s => s.trim().toUpperCase()).filter(Boolean))]; }
  toggleGame(id: number): void { const ids = this.draft.filter.gameIds; this.draft.filter.gameIds = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]; }
  toggleRegion(id: string): void { const ids = this.draft.filter.regionIds; this.draft.filter.regionIds = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]; }
  get reviewRows() {
    const values = (d: CreateEventFeedRequest, savedValue = false) => ({ Name: d.name, Enabled: String(d.enabled), Providers: d.providers.join(', '),
      Games: d.filter.gameIds.map(id => this.options.games.find(g => g.id === id)?.name ?? id).join(', '),
      Regions: d.filter.regionIds.join(', '), States: (d.filter.states ?? []).join(', '), City: d.filter.city ?? '', Attendance: d.filter.attendance,
      'Look-ahead days': String(d.filter.lookAheadDays), 'Minimum entrants': String(d.filter.minimumEntrants),
      'Open registration only': String(d.filter.registrationOpenOnly), 'Maximum editions': String(d.filter.maxEvents),
      'Delivery cooldown (hours)': d.cooldownHours == null ? (savedValue ? 'Not reported' : this.selected ? 'Keep current setting' : 'Default (5 hours)') : String(d.cooldownHours),
      Schedule: `${d.schedule.mode} ${d.schedule.intervalHours ?? d.schedule.utcTime ?? ''}` });
    const draft = values(this.draft), saved = values(this.latest ?? this.draft, true);
    return Object.entries(draft).map(([field, value]) => ({ field, draft: value, saved: saved[field as keyof typeof saved] }));
  }
  deleteFeed(): void {
    if (!this.canWrite || !this.selected || !this.deleteConfirmation) return;
    this.busy = true; this.error = this.notice = '';
    this.requests.add(this.feeds.deleteDefinition(this.selected.id).pipe(timeout(30_000)).subscribe({
      next: () => {
        this.busy = false; this.startNew(); this.notice = 'Shared feed deleted.'; this.reload();
      },
      error: error => { this.deleteConfirmation = false; this.failedWrite(error); }
    }));
  }
}
