import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { environment } from '../../../environments/environment-api';
import { WATCH_WEEK_ENABLED } from '../../services/watch-guide.service';
import { weekFixture } from '../../services/watch-week.fixture';
import { ChannelWeekState } from './channel-week.state';
import { ChannelLineupComponent } from './channel-lineup.component';
import { channelListing } from './channel-listing';

describe('Weekly Watch Guide schedule reads', () => {
  let state: ChannelWeekState;
  let http: HttpTestingController;
  let hidden = false;
  const endpoint = (id = 18) => environment.junesApiUrl + '/api/tv/channels/' + id + '/schedule';
  const read = (id = 18) => http.expectOne(endpoint(id));
  const visibility = (hide: boolean) => {
    hidden = hide;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  function scenario(check: () => void) {
    return fakeAsync(() => {
      const start = Date.now();
      hidden = false;
      spyOnProperty(document, 'hidden').and.callFake(() => hidden);
      spyOn(performance, 'now').and.callFake(() => Date.now() - start);
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
        ChannelWeekState, { provide: WATCH_WEEK_ENABLED, useValue: true }] });
      state = TestBed.inject(ChannelWeekState);
      http = TestBed.inject(HttpTestingController);
      check();
      state.show([]);
      http.verify();
      TestBed.resetTestingModule();
    }, { flush: false });
  }

  it('deduplicates overnight airings, replaces cancellations and ignores older revisions', scenario(() => {
    state.show([18]);
    tick();
    read().flush(weekFixture);
    const current = () => state.listings().get(18)!;
    expect(current().plan.filter(p => p.title === 'Coastal Classic finals').length).toBe(1);
    expect(current().plan.filter(p => p.title === 'Harbor Cup finals').length).toBe(2);
    state.show([18], 18);
    tick(299_999);
    http.expectNone(endpoint());
    tick(1);
    const replacement = structuredClone(weekFixture);
    replacement.scheduleRevision++;
    replacement.serverTime = weekFixture.nextRefreshAt;
    replacement.nextRefreshAt = '2026-11-01T05:25:00Z';
    replacement.days[0].programs = replacement.days[0].programs.filter(p => p.kind !== 'plannedLive');
    read().flush(replacement);
    expect(current().plan.some(p => p.title === 'Night League final')).toBeFalse();
    tick(300_000);
    read().flush(weekFixture);
    expect(current().week).toBeUndefined();
    expect(current().status).toBe('unavailable');
  }));

  it('honors quota across games and retries an unavailable schedule without showing false gaps', scenario(() => {
    const roster = jasmine.createSpy();
    state.show([27, 18], 18, roster);
    tick();
    read().flush(null, { status: 429, statusText: 'Limited', headers: { 'Retry-After': '10' } });
    tick(9999);
    http.expectNone(() => true);
    tick(1);
    read().flush(weekFixture);
    tick(999);
    http.expectNone(() => true);
    tick(1);
    read(27).flush(null, { status: 503, statusText: 'Unavailable', headers: { 'Retry-After': '50' } });
    expect(state.listings().get(27)?.status).toBe('unavailable');
    visibility(true);
    visibility(false);
    tick(49_999);
    http.expectNone(() => true);
    tick(1);
    read(27).flush(null, { status: 404, statusText: 'Missing' });
    expect(state.listings().get(27)?.status).toBe('missing');
    expect(roster).toHaveBeenCalledTimes(1);
  }));

  it('paces only visible games and the preferred game, reusing fresh listings during rapid switches', scenario(() => {
    const show = (preferred: number, visible: number[]) => state.show([18, 27, 33, 42], preferred, undefined, visible);
    show(27, [18]);
    tick();
    read(27).flush({ ...weekFixture, gameId: 27 });
    show(33, [18, 27]);
    show(42, [18]);
    tick(999);
    http.expectNone(() => true);
    tick(1);
    read(42).flush({ ...weekFixture, gameId: 42 });
    tick(1000);
    read().flush(weekFixture);
    show(18, []);
    tick(5000);
    show(27, [18, 42]);
    tick();
    expect(state.listings().size).toBe(3);
    http.expectNone(() => true);
  }));

  it('expires inactive listings without polling and revalidates only when visible again', scenario(() => {
    state.show([18, 27], undefined, undefined, [18]);
    tick();
    read().flush(weekFixture);
    state.show([18, 27], undefined, undefined, []);
    tick(299_999);
    expect(state.listings().get(18)?.week).toBeDefined();
    tick(1);
    expect(state.listings().has(18)).toBeFalse();
    http.expectNone(() => true);
    state.show([18, 27], undefined, undefined, [18]);
    tick();
    read().flush({ ...weekFixture, serverTime: weekFixture.nextRefreshAt, nextRefreshAt: '2026-11-01T05:25:00Z' });
    expect(state.listings().get(18)?.status).toBe('ready');
  }));

  it('retains a valid snapshot across a brief hide but removes it on a late resume', scenario(() => {
    state.show([18]);
    tick();
    read().flush(weekFixture);
    const original = state.listings().get(18);
    visibility(true);
    tick(1000);
    visibility(false);
    tick();
    expect(state.listings().get(18)).toBe(original);
    visibility(true);
    tick(300_000);
    http.expectNone(() => true);
    visibility(false);
    expect(state.listings().has(18)).toBeFalse();
    tick();
    read().flush({ ...weekFixture, serverTime: '2026-11-01T05:20:01Z', nextRefreshAt: '2026-11-01T05:25:00Z' });
    expect(state.listings().get(18)?.status).toBe('ready');
  }));

  it('expires a cached plan even while another game is loading or quota is exhausted', scenario(() => {
    state.show([18, 27], 18);
    tick();
    read().flush({ ...weekFixture, nextRefreshAt: '2026-11-01T05:15:02Z' });
    tick(1000);
    const pending = read(27);
    tick(1000);
    expect(state.listings().has(18)).toBeFalse();
    expect(pending.cancelled).toBeFalse();
    pending.flush(null, { status: 429, statusText: 'Limited', headers: { 'Retry-After': '20' } });
    visibility(true);
    tick(1000);
    visibility(false);
    tick(18_999);
    http.expectNone(() => true);
    tick(1);
    read().flush({ ...weekFixture, serverTime: '2026-11-01T05:15:22Z' });
  }));

  it('cancels reads while hidden, refreshing once on resume and removing disabled rows', scenario(() => {
    state.show([18]);
    tick();
    const first = read();
    visibility(true);
    expect(first.cancelled).toBeTrue();
    tick(300_000);
    http.expectNone(() => true);
    visibility(false);
    tick();
    read().flush(weekFixture);
    expect(state.listings().get(18)?.status).toBe('ready');
    state.show([]);
    expect(state.listings().size).toBe(0);
  }));

  it('tunes the channel from any timeline segment and reserves details for Schedule', scenario(() => {
    state.show([18]);
    tick();
    read().flush(weekFixture);
    const fixture = TestBed.createComponent(ChannelLineupComponent);
    const root: HTMLElement = fixture.nativeElement;
    const available = state.listings().get(18)!;
    const listing = channelListing({ channel: { gameId: 18, name: 'Marvel' },
      status: 'unavailable', guide: null }, 0, null, available);
    fixture.componentRef.setInput('channels', [listing]);
    const tune = jasmine.createSpy();
    fixture.componentInstance.choose.subscribe(tune);
    fixture.detectChanges();
    const days = root.querySelectorAll<HTMLButtonElement>('.days button');
    expect(days.length).toBe(7);
    expect(days[0].textContent).toContain('Locked');
    expect(days[1].textContent).toContain('Expected');
    const slots = [...root.querySelectorAll<HTMLButtonElement>('.track .slot')];
    expect(slots.slice(0, 3).map(s => s.querySelector('strong')?.textContent?.trim())).toEqual([
      'Metro Open top eight', 'Night League final', 'Metro Open top eight'
    ]);
    expect(slots[1].classList.contains('planned')).toBeTrue();
    expect(slots[1].getAttribute('aria-label')).toContain('Expected live');
    expect(slots.slice(0, 3).map(s => [s.style.left, s.style.width])).toEqual([
      ['0%', '10%'], ['10%', '20%'], ['30%', '10%']
    ]);
    expect(slots[0].getAttribute('aria-label')).not.toBe(slots[2].getAttribute('aria-label'));
    expect(root.querySelector('.reserved')?.textContent).toContain('Studio break');
    expect(root.querySelector('.channel-name')?.textContent).toContain('Signal interrupted');
    const details = jasmine.createSpy();
    fixture.componentInstance.schedule.subscribe(details);
    slots.slice(0, 3).forEach(button => button.click());
    const shown = listing.upcoming.slice(0, 3);
    expect(tune.calls.allArgs()).toEqual([[18], [18], [18]]);
    expect(details).not.toHaveBeenCalled();
    const schedule = root.querySelector<HTMLButtonElement>('.details')!;
    expect(schedule.textContent).toContain('Schedule');
    schedule.click();
    expect(details).toHaveBeenCalledOnceWith(18);
    expect(tune).toHaveBeenCalledTimes(3);
    expect(new Set(shown.map(slot => slot.key)).size).toBe(3);
    days[1].click();
    fixture.detectChanges();
    expect(root.textContent).toContain('Coastal Classic finals');
    expect(root.textContent).toContain('Full schedule');
    days[2].click();
    fixture.detectChanges();
    expect(root.textContent).toContain('Reserved day');
    days[4].click();
    fixture.detectChanges();
    expect(root.textContent).toContain('No programs in this window');
    expect(tune).toHaveBeenCalledTimes(3);
    root.querySelector<HTMLButtonElement>('.tune-track')!.click();
    expect(tune).toHaveBeenCalledTimes(4);
    expect(details).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
    fixture.destroy();
  }));
});
