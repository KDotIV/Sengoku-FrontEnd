import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import type { ChannelGuide, ReplaySlot } from '../../services/watch-guide.models';
import { channelListing } from './channel-listing';
import { WatchTestPatternComponent } from './watch-test-pattern.component';

const channel = { gameId: 18, name: 'Example game' };
const slot: ReplaySlot = {
  startsAt: '2026-12-13T18:01:00Z', endsAt: '2026-12-13T18:31:00Z',
  video: {
    gameId: 18, provider: 'twitch', tournamentId: 1, title: 'Finals',
    videoId: '12345', broadcasterId: '67890', durationSeconds: 1800, available: true,
    verifiedAt: '2026-12-13T17:00:00Z', validUntil: '2026-12-13T20:00:00Z'
  }
};
const guide: ChannelGuide = {
  gameId: 18, version: 2, kind: 'empty', publishedAt: '2026-12-13T17:01:00Z',
  startsAt: '2026-12-13T17:30:00Z', endsAt: slot.endsAt,
  reservations: [{ startsAt: '2026-12-13T17:59:00Z', endsAt: '2026-12-13T18:00:00Z' }],
  serverTime: '2026-12-13T17:58:00Z', nextTransitionAt: '2026-12-13T17:59:00Z',
  replay: null, offsetSeconds: null, slots: [slot], live: []
};

describe('Watch Guide test pattern', () => {
  it('counts down to the replay across a reservation and waits for Junes at the boundary', fakeAsync(() => {
    const fixture = TestBed.createComponent(WatchTestPatternComponent);
    const root: HTMLElement = fixture.nativeElement;
    let elapsed = 1600;
    spyOn(performance, 'now').and.callFake(() => elapsed);
    const standby = channelListing({ channel, status: 'ready', guide, observedAt: 100 }, 0, null).standby;
    fixture.componentRef.setInput('message', standby);
    fixture.detectChanges();
    expect(root.textContent).toContain('Finals');
    expect(root.querySelector('[role="timer"]')?.textContent).toBe('00:02:59');
    // Simulate a delayed timer. The remaining time always follows the monotonic clock.
    elapsed = 180_000;
    tick(500);
    fixture.detectChanges();
    expect(root.querySelector('[role="timer"]')?.textContent).toBe('00:00:01');
    elapsed = 180_100;
    tick(100);
    fixture.detectChanges();
    expect(root.querySelector('[role="timer"]')).toBeNull();
    expect(root.textContent).toContain('Checking the schedule');
    fixture.destroy();
  }, { flush: false }));

  it('cancels a withdrawn replay timer and does not treat a reservation as a program', fakeAsync(() => {
    const fixture = TestBed.createComponent(WatchTestPatternComponent);
    const root: HTMLElement = fixture.nativeElement;
    const change = (schedule: ChannelGuide) => {
      const row = { channel, status: 'ready' as const, guide: schedule, observedAt: performance.now() };
      fixture.componentRef.setInput('message', channelListing(row, 0, null).standby);
      fixture.detectChanges();
    };
    change(guide);
    expect(root.querySelector('[role="timer"]')).not.toBeNull();
    change({ ...guide, slots: [] });
    expect(root.textContent).not.toContain('Finals');
    expect(root.querySelector('[role="timer"]')).toBeNull();
    change(guide);
    fixture.destroy();
  }, { flush: false }));
});
