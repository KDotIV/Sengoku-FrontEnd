import { ChangeDetectionStrategy, Component, inject, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { FeedsService } from '../../../services/feeds.service';
import { CreateMajorCalendarEdition, EventFeedOptions, MajorCalendarEdition } from '../../../services/feeds.models';
import { parseUtcDate } from '../../../shared/utc-date';
import { AdminEditor } from './admin-editor';
import { AdminReviewComponent } from './admin-review.component';
import { calendarValidation } from './admin-validation';
import { MAJOR_STARTERS, MajorStarter } from './major-calendar-starters';

@Component({
  selector: 'app-major-calendar-admin', imports: [FormsModule, DatePipe, AdminReviewComponent],
  templateUrl: './major-calendar-admin.component.html', styleUrl: './admin-form.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class MajorCalendarAdminComponent extends AdminEditor<CreateMajorCalendarEdition, MajorCalendarEdition> {
  @Input({ required: true }) options!: EventFeedOptions;
  private readonly feeds = inject(FeedsService);
  readonly starters = MAJOR_STARTERS;
  readonly utc = parseUtcDate;
  source: MajorStarter | null = null;
  draft = this.empty();
  protected empty(): CreateMajorCalendarEdition {
    return { name: '', circuit: null, gameIds: [], startsAt: '', endsAt: null, registrationOpensAt: null,
      registrationClosesAt: null, city: null, state: null, country: null, startggId: null, online: false, active: false };
  }
  protected read() { return this.feeds.listMajorCalendar(); }
  protected copy(item: MajorCalendarEdition): CreateMajorCalendarEdition {
    const { id, version, ...draft } = item;
    return structuredClone(draft);
  }
  protected write() {
    const d = this.draft;
    const request: CreateMajorCalendarEdition = { ...d, name: d.name.trim(), circuit: d.circuit?.trim() || null,
      endsAt: d.endsAt || null, registrationOpensAt: d.registrationOpensAt || null, registrationClosesAt: d.registrationClosesAt || null,
      city: d.city?.trim() || null, state: d.state?.trim().toUpperCase() || null, country: d.country?.trim().toUpperCase() || null,
      startggId: this.selected?.startggId ?? d.startggId ?? null };
    return this.selected ? this.feeds.updateMajorCalendarEdition(this.selected.id, { ...request, version: this.selected.version })
      : this.feeds.createMajorCalendarEdition(request);
  }
  validate(): string {
    if (this.selected?.startggId != null && this.draft.startggId !== this.selected.startggId) return 'The saved parent Start.gg ID cannot be changed or removed.';
    return calendarValidation(this.draft, this.options);
  }
  override select(item: MajorCalendarEdition): void { if (this.canWrite) this.source = null; super.select(item); }
  override startNew(): void { if (this.canWrite) this.source = null; super.startNew(); }
  protected override rebase(latest: MajorCalendarEdition): void {
    if (latest.startggId != null) this.draft.startggId = latest.startggId;
  }
  toggleGame(id: number): void { const ids = this.draft.gameIds; this.draft.gameIds = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]; }
  starterExists(starter: MajorStarter): boolean {
    return this.items.some(item => item.name.toLowerCase() === starter.edition.name.toLowerCase() ||
      (item.circuit === starter.edition.circuit && item.city === starter.edition.city && this.utc(item.startsAt)?.getTime() === this.utc(starter.edition.startsAt)?.getTime()));
  }
  useStarter(starter: MajorStarter): void {
    if (!this.canWrite || this.starterExists(starter)) return;
    this.startNew(); this.source = starter; this.draft = structuredClone(starter.edition);
    this.draft.gameIds = this.draft.gameIds.filter(id => this.options.games.some(game => game.id === id));
    this.notice = 'Starter loaded as an inactive draft. Review the source, dates, and announced games before saving.';
  }
  get reviewRows() {
    const values = (d: CreateMajorCalendarEdition) => ({ Name: d.name, Circuit: d.circuit ?? '', Active: String(d.active),
      'Parent Start.gg ID': String(d.startggId ?? 'Unassigned'), Games: d.gameIds.map(id => this.options.games.find(g => g.id === id)?.name ?? id).join(', '),
      Starts: d.startsAt, Ends: d.endsAt ?? '', 'Registration opens': d.registrationOpensAt ?? '', 'Registration closes': d.registrationClosesAt ?? '',
      Online: String(d.online), City: d.city ?? '', 'State / province': d.state ?? '', Country: d.country ?? '' });
    const draft = values(this.draft), saved = values(this.latest ?? this.draft);
    return Object.entries(draft).map(([field, value]) => ({ field, draft: value, saved: saved[field as keyof typeof saved] }));
  }
}
