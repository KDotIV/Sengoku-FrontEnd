import { fakeAsync, tick } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { LeagueLoadState } from './league-load-state';

describe('Independent league request state', () => {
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
  }));
  it('explains rate limiting without an automatic retry', () => {
    const state = new LeagueLoadState<number[]>();
    state.load(throwError(() => new HttpErrorResponse({ status: 429 })), 'Standings');
    expect(state.error).toContain('Wait a moment');
  });
});
