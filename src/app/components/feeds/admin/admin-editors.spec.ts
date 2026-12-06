import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';
import { FeedsService } from '../../../services/feeds.service';
import { UserService } from '../../../services/user.service';
import { EventFeedDefinition, MajorCalendarEdition } from '../../../services/feeds.models';
import { feedOptions, testFeed } from '../feeds.test-data';
import { FeedAdminAccess } from './feed-admin-access';
import { AdminFeedEditorComponent } from './admin-feed-editor.component';
import { MajorCalendarAdminComponent } from './major-calendar-admin.component';
import { calendarValidation, feedValidation, offsetDate } from './admin-validation';
import { MAJOR_STARTERS } from './major-calendar-starters';

const options = { ...feedOptions, schedules: [
  { id: 'OnInsert', name: 'When events arrive', defaultIntervalHours: null, requiresUtcTime: false },
  { id: 'Daily', name: 'Daily', defaultIntervalHours: null, requiresUtcTime: true },
  { id: 'Interval', name: 'Interval', defaultIntervalHours: 6, requiresUtcTime: false }
] };
const calendar: MajorCalendarEdition = { id: 12, version: 4, name: 'Local major', gameIds: [33945],
  startsAt: '2026-12-10T10:00:00-05:00', endsAt: '2026-12-12T18:00:00-05:00', active: true, online: false,
  city: 'Atlanta', state: 'GA', country: 'US', startggId: null };
function providers() {
  const users = { account: signal({ userId: 1, isAdmin: true }), ready: signal(true) };
  const feeds = jasmine.createSpyObj<FeedsService>('feeds', ['listDefinitions', 'createDefinition', 'updateDefinition', 'deleteDefinition',
    'listMajorCalendar', 'createMajorCalendarEdition', 'updateMajorCalendarEdition']);
  feeds.listDefinitions.and.returnValue(of([structuredClone(testFeed)]));
  feeds.listMajorCalendar.and.returnValue(of([structuredClone(calendar)]));
  TestBed.configureTestingModule({ providers: [FeedAdminAccess, { provide: UserService, useValue: users }, { provide: FeedsService, useValue: feeds }] });
  return { users, feeds, access: TestBed.inject(FeedAdminAccess) };
}
function setupFeed() {
  const services = providers();
  const fixture = TestBed.createComponent(AdminFeedEditorComponent);
  fixture.componentRef.setInput('options', options); fixture.detectChanges();
  fixture.componentInstance.select(testFeed);
  return { ...services, fixture, component: fixture.componentInstance };
}
function setupCalendar() {
  const services = providers();
  const fixture = TestBed.createComponent(MajorCalendarAdminComponent);
  fixture.componentRef.setInput('options', options); fixture.detectChanges();
  fixture.componentInstance.select(calendar);
  return { ...services, fixture, component: fixture.componentInstance };
}
describe('Admin feed writes', () => {
  it('defaults new feeds to five hours and loads saved cooldowns without resetting them', () => {
    const { component, fixture } = setupFeed();
    component.startNew(); expect(component.draft.cooldownHours).toBe(5);
    for (const cooldownHours of [0, 1, 24, 168, null, undefined]) {
      component.select({ ...testFeed, cooldownHours }); fixture.detectChanges();
      expect(component.draft.cooldownHours).toBe(cooldownHours);
      component.setMode('Daily'); component.setMode('Interval'); component.setMode('OnInsert');
      expect(component.draft.cooldownHours).toBe(cooldownHours);
    }
    expect(fixture.nativeElement.textContent).toContain('Leave blank to keep the current saved cooldown');
  });
  it('validates integer cooldown bounds and permits the backend default/preserve behavior', () => {
    const { component, feeds } = setupFeed();
    for (const value of [-1, 169, 1.5, NaN, Infinity]) {
      component.draft.cooldownHours = value; component.save();
      expect(component.error).toContain('0–168');
    }
    expect(feeds.updateDefinition).not.toHaveBeenCalled();
    for (const value of [0, 1, 5, 168, null, undefined]) {
      component.draft.cooldownHours = value;
      expect(component.validate()).toBe('');
    }
  });
  it('sends zero from the rendered admin control and reloads the saved policy and version', async () => {
    const { component, feeds, fixture } = setupFeed();
    fixture.detectChanges(); await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input[name="cooldownHours"]') as HTMLInputElement;
    input.value = '0'; input.dispatchEvent(new Event('input')); fixture.detectChanges();
    feeds.updateDefinition.and.returnValue(of({ ...testFeed, cooldownHours: 0, version: 4 }));
    feeds.listDefinitions.and.returnValue(of([{ ...testFeed, cooldownHours: 0, version: 4 }]));
    component.save();
    expect(feeds.updateDefinition.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ cooldownHours: 0, expectedVersion: 3 }));
    expect(component.draft.cooldownHours).toBe(0); expect(component.selected?.version).toBe(4);
  });
  it('retains cooldown edits through conflicts and lets the admin adopt the saved policy', () => {
    const { component, feeds } = setupFeed();
    component.draft.cooldownHours = 24;
    feeds.updateDefinition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    feeds.listDefinitions.and.returnValue(of([{ ...testFeed, cooldownHours: 0, version: 7 }]));
    component.save(); component.save();
    expect(feeds.updateDefinition).toHaveBeenCalledTimes(1);
    expect(component.reviewRows.find(row => row.field === 'Delivery cooldown (hours)')).toEqual({ field: 'Delivery cooldown (hours)', draft: '24', saved: '0' });
    component.keepDraft();
    expect(component.draft.cooldownHours).toBe(24); expect(component.selected?.version).toBe(7);
    feeds.updateDefinition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    feeds.listDefinitions.and.returnValue(of([{ ...testFeed, cooldownHours: 24, version: 8 }]));
    component.save(); component.save();
    expect(feeds.updateDefinition).toHaveBeenCalledTimes(2);
    component.useSaved();
    expect(component.draft.cooldownHours).toBe(24); expect(component.selected?.version).toBe(8);
  });

  it('retains the draft after 409 and requires review before saving with the current version', () => {
    const { component, feeds } = setupFeed();
    component.draft.name = 'My edited name';
    feeds.updateDefinition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    feeds.listDefinitions.and.returnValue(of([{ ...testFeed, name: 'Other admin name', version: 7 }]));
    component.save(); component.save();
    expect(component.draft.name).toBe('My edited name'); expect(component.selected?.version).toBe(3);
    expect(component.reviewRows.find(row => row.field === 'Name')?.saved).toBe('Other admin name');
    expect(feeds.updateDefinition).toHaveBeenCalledTimes(1);
    component.keepDraft();
    feeds.updateDefinition.and.returnValue(of({ ...testFeed, version: 8, name: 'My edited name' }));
    feeds.listDefinitions.and.returnValue(of([{ ...testFeed, version: 8, name: 'My edited name' }]));
    component.save();
    expect(feeds.updateDefinition.calls.mostRecent().args[1].expectedVersion).toBe(7);
    expect(component.selected?.version).toBe(8);
  });
  it('blocks writes until failed conflict recovery is explicitly reloaded', () => {
    const { component, feeds } = setupFeed();
    feeds.updateDefinition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    feeds.listDefinitions.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.save(); component.keepDraft(); component.save();
    expect(component.canWrite).toBeFalse(); expect(feeds.updateDefinition).toHaveBeenCalledTimes(1);
    feeds.listDefinitions.and.returnValue(of([{ ...testFeed, version: 4 }])); component.reload(); component.keepDraft();
    expect(component.canWrite).toBeTrue();
  });
  it('does not replay an ambiguous create and exposes the current list for review', () => {
    const { component, feeds } = setupFeed();
    component.startNew(); component.draft = structuredClone(testFeed);
    feeds.createDefinition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    component.save(); component.save();
    expect(component.reviewRequired).toBeTrue(); expect(component.items.length).toBe(1);
    expect(feeds.createDefinition).toHaveBeenCalledTimes(1);
    component.useSaved(); component.select(component.items[0]);
    expect(component.selected?.id).toBe(testFeed.id);
  });
  it('removes privileged write access immediately after a 403', () => {
    const { component, feeds, access } = setupFeed();
    feeds.updateDefinition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    component.save(); component.save();
    expect(access.allowed()).toBeFalse(); expect(feeds.updateDefinition).toHaveBeenCalledTimes(1);
  });
  it('requires confirmation for shared deletion and handles a lost response without resending', () => {
    const { component, feeds } = setupFeed();
    component.deleteFeed(); expect(feeds.deleteDefinition).not.toHaveBeenCalled();
    feeds.deleteDefinition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    feeds.listDefinitions.and.returnValue(of([])); component.deleteConfirmation = true; component.deleteFeed();
    expect(component.latest).toBeNull(); expect(component.canWrite).toBeFalse();
    component.keepDraft(); expect(component.canWrite).toBeFalse();
    component.useSaved(); expect(component.selected).toBeNull(); expect(feeds.deleteDefinition).toHaveBeenCalledTimes(1);
  });
  it('cancels pending writes on navigation and guards direct calls after role loss', () => {
    const { component, feeds, fixture, users } = setupFeed();
    const pending = new Subject<EventFeedDefinition>(); feeds.updateDefinition.and.returnValue(pending);
    component.save(); expect(pending.observed).toBeTrue(); fixture.destroy(); expect(pending.observed).toBeFalse();
    users.account.set({ userId: 1, isAdmin: false }); component.busy = false; component.save();
    expect(feeds.updateDefinition).toHaveBeenCalledTimes(1);
  });
  it('validates limits, locations and schedule fields before sending', () => {
    const { component, feeds } = setupFeed();
    component.draft.filter.gameIds = []; component.save(); expect(feeds.updateDefinition).not.toHaveBeenCalled();
    component.draft = structuredClone(testFeed); component.setMode('Interval');
    expect(component.draft.schedule).toEqual({ mode: 'Interval', intervalHours: 6 });
    component.setMode('Daily'); expect(component.draft.schedule).toEqual({ mode: 'Daily', utcTime: '12:00' });
    component.draft.filter.maxEvents = 11; expect(feedValidation(component.draft, options)).toContain('1–10');
  });
});
describe('Admin calendar writes', () => {
  it('reloads the new version after an ID-only response, including withdrawal', () => {
    const { component, feeds } = setupCalendar();
    component.draft.active = false;
    feeds.updateMajorCalendarEdition.and.returnValue(of({ id: 12 }));
    feeds.listMajorCalendar.and.returnValue(of([{ ...calendar, version: 5, active: false }])); component.save();
    expect(feeds.updateMajorCalendarEdition.calls.mostRecent().args[1].version).toBe(4);
    expect(feeds.updateMajorCalendarEdition.calls.mostRecent().args[1].active).toBeFalse();
    expect(component.selected?.version).toBe(5); expect(component.draft.active).toBeFalse();
  });
  it('remembers a successful create ID if the following version reload fails', () => {
    const { component, feeds } = setupCalendar();
    component.startNew(); component.draft = { ...calendar, name: 'New major' };
    feeds.createMajorCalendarEdition.and.returnValue(of({ id: 99 }));
    feeds.listMajorCalendar.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.save(); component.save(); expect(feeds.createMajorCalendarEdition).toHaveBeenCalledTimes(1);
    feeds.listMajorCalendar.and.returnValue(of([{ ...calendar, id: 99, version: 1, name: 'New major' }]));
    component.reload(); expect(component.selected?.id).toBe(99); expect(component.reviewRequired).toBeFalse();
  });
  it('retains edits on conflict but preserves a parent ID assigned by another admin', () => {
    const { component, feeds } = setupCalendar();
    component.draft.name = 'My draft'; component.draft.startggId = 100;
    feeds.updateMajorCalendarEdition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    feeds.listMajorCalendar.and.returnValue(of([{ ...calendar, version: 5, startggId: 200 }])); component.save();
    expect(component.draft.startggId).toBe(100); expect(component.reviewRequired).toBeTrue(); component.keepDraft();
    expect(component.draft.name).toBe('My draft'); expect(component.draft.startggId).toBe(200);
    component.draft.startggId = null; component.save(); expect(feeds.updateMajorCalendarEdition).toHaveBeenCalledTimes(1);
    expect(component.error).toContain('cannot be changed');
  });
  it('requires valid ordered dates with offsets and in-person locations', () => {
    expect(offsetDate('2026-02-30T10:00:00Z')).toBeNull(); expect(offsetDate('2026-03-01T10:00:00')).toBeNull();
    expect(offsetDate('2026-03-01T10:00:00+14:30')).toBeNull();
    expect(offsetDate('2026-03-01T10:00:00+09:00')).toBe(Date.parse('2026-03-01T01:00:00Z'));
    expect(calendarValidation({ ...calendar, endsAt: '2026-01-01T00:00:00Z' }, options)).toContain('end');
    expect(calendarValidation({ ...calendar, state: '' }, options)).toContain('state/province');
    expect(calendarValidation({ ...calendar, registrationOpensAt: '2026-12-01T10:00:00Z', registrationClosesAt: '2026-11-01T10:00:00Z' }, options)).toContain('Registration');
  });
  it('loads sourced starters without saving, filters unsupported games and prevents known duplicates', () => {
    const { component, feeds } = setupCalendar(); const starter = MAJOR_STARTERS.find(s => s.key === 'combo-2026')!;
    component.useStarter(starter);
    expect(component.draft.active).toBeFalse(); expect(component.draft.startggId).toBeNull();
    expect(component.draft.gameIds).toEqual([33945, 48548]); expect(feeds.createMajorCalendarEdition).not.toHaveBeenCalled();
    component.items = [{ ...starter.edition, id: 100, version: 1 }]; expect(component.starterExists(starter)).toBeTrue();
    expect(MAJOR_STARTERS.filter(s => s.edition.circuit === 'DreamHack').length).toBe(3);
    for (const item of MAJOR_STARTERS) {
      expect(offsetDate(item.edition.startsAt)).not.toBeNull(); expect(offsetDate(item.edition.endsAt!)).not.toBeNull();
      expect(item.edition.active).toBeFalse(); expect(item.sources.length).toBeGreaterThan(0);
    }
  });
});
