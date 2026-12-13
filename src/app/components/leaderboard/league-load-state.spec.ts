import { fakeAsync, tick } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { LeagueLoadState } from './league-load-state';

describe('Independent league request state', () => {
  it('throttles rapid manual refreshes independently, honors Retry-After and resets for new routes', fakeAsync(() => {
    const standings = new LeagueLoadState<number[]>(), schedule = new LeagueLoadState<number[]>();
    standings.load(of([1]), 'Standings');
    standings.load(of([2]), 'Standings');
    tick(399);
    standings.load(of([3]), 'Standings');
    expect(standings.data).toEqual([2]);
    expect(standings.busy).toBeTrue();
    tick(1);
    expect(standings.busy).toBeFalse();
    standings.load(throwError(() => new HttpErrorResponse({
      status: 429, headers: new HttpHeaders({ 'Retry-After': '2' })
    })), 'Standings');
    schedule.load(of([4]), 'Schedule');
    expect(schedule.busy).toBeFalse();
    tick(1999);
    expect(standings.busy).toBeTrue();
    tick(1);
    expect(standings.busy).toBeFalse();
    expect(standings.status).toBe('error');
    standings.load(of([5]), 'Standings');
    standings.reset();
    expect(standings.busy).toBeFalse();
  }));
  it('distinguishes pending, loaded-empty and error states, and clears an error on retry', () => {
    const state = new LeagueLoadState<number[]>(), pending = new Subject<number[]>();
    state.load(pending, 'Schedule'); expect(state.status).toBe('loading'); expect(state.data).toBeNull();
    pending.error(new Error('private database details'));
    expect(state.status).toBe('error'); expect(state.error).toBe('Schedule could not be loaded. Try again.');
    state.load(of([]), 'Schedule'); expect(state.status).toBe('loaded'); expect(state.data).toEqual([]); expect(state.error).toBe('');
  });
  it('cancels obsolete requests so an old route cannot replace new data', () => {
    const state = new LeagueLoadState<number[]>(), old = new Subject<number[]>();
    state.load(old, 'Schedule'); state.load(of([2]), 'Schedule'); old.next([1]);
    expect(state.data).toEqual([2]); expect(old.observed).toBeFalse();
    state.reset(); expect(state.status).toBe('idle'); expect(state.data).toBeNull();
  });
  it('bounds loading time and allows an explicit retry', fakeAsync(() => {
    const state = new LeagueLoadState<number[]>(); state.load(NEVER, 'Standings');
    tick(20_000); expect(state.status).toBe('error'); expect(state.error).toContain('took too long');
    state.load(of([1]), 'Standings'); expect(state.data).toEqual([1]);
    state.reset();
  }));
  it('explains rate limiting without an automatic retry', () => {
    const state = new LeagueLoadState<number[]>();
    state.load(throwError(() => new HttpErrorResponse({ status: 429 })), 'Standings');
    expect(state.error).toContain('Wait a moment');
  });
  it('distinguishes missing leagues and temporary failures from empty standings', () => {
    const state = new LeagueLoadState<unknown>();
    for (const status of [404, 503]) {
      state.load(throwError(() => new HttpErrorResponse({ status })), 'Standings');
      expect(state.status).toBe('error'); expect(state.data).toBeNull();
      expect(state.error).toContain(status === 404 ? 'this league could not be found' : 'temporarily unavailable');
    }
  });
});
