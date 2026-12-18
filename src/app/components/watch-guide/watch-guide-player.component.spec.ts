import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { WatchGuideMedia, WatchGuidePlayerComponent } from './watch-guide-player.component';

// Stand-ins for the public SDK entry points. No third-party requests or playback.
class TwitchPlayer {
  static READY = 'ready';
  static PLAYBACK_BLOCKED = 'blocked';
  static PAUSE = 'paused';
  static PLAYING = 'playing';
  static ENDED = 'ended';
  static OFFLINE = 'offline';
  static instances: TwitchPlayer[];
  play = jasmine.createSpy('play');
  setMuted = jasmine.createSpy('setMuted');
  getMuted = jasmine.createSpy('getMuted').and.returnValue(true);
  getCurrentTime = jasmine.createSpy('getCurrentTime');
  seek = jasmine.createSpy('seek');
  destroy = jasmine.createSpy('destroy');
  events = new Map<string, () => void>();
  addEventListener(name: string, fn: () => void) { this.events.set(name, fn); }
  constructor(id: string, readonly options: object) {
    document.getElementById(id)!.appendChild(document.createElement('iframe'));
    TwitchPlayer.instances.push(this);
  }
}

class YouTubePlayer {
  static instances: YouTubePlayer[];
  cueVideoById = jasmine.createSpy('cueVideoById');
  playVideo = jasmine.createSpy('playVideo');
  seekTo = jasmine.createSpy('seekTo');
  getCurrentTime = jasmine.createSpy('getCurrentTime');
  mute = jasmine.createSpy('mute');
  unMute = jasmine.createSpy('unMute');
  isMuted = jasmine.createSpy('isMuted').and.returnValue(true);
  setPlaybackRate = jasmine.createSpy('setPlaybackRate');
  destroy = jasmine.createSpy('destroy');
  constructor(element: HTMLElement, readonly options: {
    playerVars: object;
    events: {
      onReady(event: { target: YouTubePlayer }): void;
      onStateChange(event: { data: number }): void;
      onPlaybackRateChange(event: { data: number; target: YouTubePlayer }): void;
      onError(event: { data: number }): void;
      onAutoplayBlocked(): void;
    };
  }) {
    element.replaceWith(document.createElement('iframe'));
    YouTubePlayer.instances.push(this);
  }
}

const twitch: WatchGuideMedia = { provider: 'twitch', kind: 'replay', id: '123456789', identity: 'slot', offsetSeconds: 300, validUntil: 60_000 };
const youtube: WatchGuideMedia = { provider: 'youtube', kind: 'replay', id: '_abc-123xyz', identity: 'slot', offsetSeconds: 0, validUntil: 60_000 };

describe('TV_FGC player', () => {
  const host = window as Window & { Twitch?: unknown; YT?: unknown };
  let fixture: ComponentFixture<WatchGuidePlayerComponent>;
  let root: HTMLElement;
  let size: DOMRect;
  let oldTwitch: unknown;
  let oldYouTube: unknown;
  let elapsed: number;
  let visible: (ratio: number) => void;

  beforeEach(() => {
    [oldTwitch, oldYouTube] = [host.Twitch, host.YT];
    host.Twitch = { Player: TwitchPlayer };
    host.YT = { Player: YouTubePlayer };
    TwitchPlayer.instances = [];
    YouTubePlayer.instances = [];
    elapsed = 0;
    spyOn(performance, 'now').and.callFake(() => elapsed);
    spyOn(window, 'IntersectionObserver').and.callFake(function(callback: IntersectionObserverCallback) {
      const observer = jasmine.createSpyObj<IntersectionObserver>('visibility', ['observe', 'disconnect']);
      visible = ratio => callback([{ intersectionRatio: ratio } as IntersectionObserverEntry], observer);
      return observer;
    });
    fixture = TestBed.createComponent(WatchGuidePlayerComponent);
    root = fixture.nativeElement;
    fixture.componentRef.setInput('media', twitch);
    fixture.detectChanges();
    visible(1);
    size = new DOMRect(0, 0, 400, 300);
    spyOn(root.querySelector('.mount')!, 'getBoundingClientRect').and.callFake(() => size);
  });
  afterEach(() => {
    fixture.destroy();
    [host.Twitch, host.YT] = [oldTwitch, oldYouTube];
  });

  function show(media: WatchGuideMedia): void {
    fixture.componentRef.setInput('media', { ...media });
    fixture.detectChanges();
    flushMicrotasks();
    fixture.detectChanges();
  }

  it('autoplays a muted Twitch VOD, offers Play after blocking and keeps the same player on refresh', fakeAsync(() => {
    show(twitch);
    const player = TwitchPlayer.instances[0];
    expect(player.options).toEqual({
      width: '100%', height: '100%', video: 'v123456789', time: '0h5m0s',
      autoplay: false, muted: true, parent: [location.hostname]
    });
    player.events.get('ready')!();
    fixture.detectChanges();
    expect(player.setMuted).toHaveBeenCalledWith(true);
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(player.seek).toHaveBeenCalledOnceWith(300);
    player.events.get('blocked')!();
    fixture.detectChanges();
    expect(fixture.componentInstance.state()).toBe('blocked');
    fixture.componentInstance.tune(false);
    expect(player.play).toHaveBeenCalledTimes(2);
    player.events.get('playing')!();
    show({ ...twitch, offsetSeconds: 3661 });
    expect(TwitchPlayer.instances.length).toBe(1);
    expect(fixture.componentInstance.link()).toBe('https://www.twitch.tv/videos/123456789?t=1h1m1s');
    expect(root.querySelector('a, button')).toBeNull();
    show({ ...twitch, offsetSeconds: 0, identity: 'new-slot' });
    expect(player.destroy).toHaveBeenCalled();
    expect(TwitchPlayer.instances[1].options).toEqual(jasmine.objectContaining({ time: '0h0m0s' }));
    TwitchPlayer.instances[1].events.get('ready')!();
    expect(root.querySelectorAll('iframe').length).toBe(1);
  }));

  it('refreshes once on a live provider ending and ignores events from an old channel', fakeAsync(() => {
    const ended = jasmine.createSpy('ended');
    fixture.componentInstance.ended.subscribe(ended);
    const live = { ...twitch, kind: 'live' as const, id: 'test_channel', offsetSeconds: 0 };
    show(live);
    const player = TwitchPlayer.instances[0];
    expect(player.options).toEqual(jasmine.objectContaining({ channel: live.id }));
    expect(player.options).not.toEqual(jasmine.objectContaining({ video: jasmine.anything() }));
    player.events.get('offline')!();
    player.events.get('ended')!();
    show(live);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain('Retry player');
    expect(root.querySelector('a')?.href).toBe('https://www.twitch.tv/test_channel');
    show(youtube);
    const yt = YouTubePlayer.instances[0];
    yt.options.events.onReady({ target: yt });
    player.events.get('ended')!();
    expect(ended).toHaveBeenCalledTimes(1);
    yt.options.events.onStateChange({ data: 0 });
    expect(ended).toHaveBeenCalledTimes(2);
    expect(yt.destroy).toHaveBeenCalled();
  }));

  it('measures the usable frame and keeps an external link when it cannot fit', fakeAsync(() => {
    size.width = 390;
    show(twitch);
    expect(root.textContent).toContain('Rotate to watch');
    expect(root.textContent).toContain('Open on Twitch');
    size.width = 399;
    show(twitch);
    expect(TwitchPlayer.instances.length).toBe(0);
    size.width = 400;
    size.height = 299;
    show(twitch);
    expect(TwitchPlayer.instances.length).toBe(0);
    size.height = 300;
    show(twitch);
    expect(TwitchPlayer.instances.length).toBe(1);
    size.width = 199;
    show(youtube);
    expect(TwitchPlayer.instances[0].destroy).toHaveBeenCalled();
    expect(root.textContent).toContain('Open on YouTube');
    expect(YouTubePlayer.instances.length).toBe(0);
    size.width = size.height = 200;
    show(youtube);
    const yt = YouTubePlayer.instances[0];
    yt.options.events.onReady({ target: yt });
    expect(yt.cueVideoById).toHaveBeenCalledWith({ videoId: youtube.id, startSeconds: 0 });
    yt.options.events.onStateChange({ data: 5 });
    expect(yt.mute).toHaveBeenCalledBefore(yt.playVideo);
  }));

  it('waits for the replay cue after YouTube API readiness and starts once without a click', fakeAsync(() => {
    show({ ...youtube, startedAt: -1_860_000 });
    const yt = YouTubePlayer.instances[0];
    const events = yt.options.events;
    events.onReady({ target: yt });
    expect(yt.cueVideoById).toHaveBeenCalledOnceWith({ videoId: youtube.id, startSeconds: 1860 });
    events.onStateChange({ data: -1 });
    expect(yt.playVideo).not.toHaveBeenCalled();
    expect(yt.seekTo).not.toHaveBeenCalled();
    elapsed = 2_000;
    tick(2_000);
    events.onStateChange({ data: 5 });
    events.onStateChange({ data: 5 });
    expect(yt.mute).toHaveBeenCalledBefore(yt.seekTo);
    expect(yt.seekTo).toHaveBeenCalledOnceWith(1862, true);
    expect(yt.playVideo).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));

  it('joins at the moving clock after delayed visibility, then resyncs on native resume without restarting', fakeAsync(() => {
    visible(.5);
    show({ ...youtube, offsetSeconds: 1860, startedAt: -1_860_000 });
    const yt = YouTubePlayer.instances[0];
    const events = yt.options.events;
    elapsed = 3200;
    events.onReady({ target: yt });
    expect(yt.cueVideoById).toHaveBeenCalledWith({ videoId: youtube.id, startSeconds: 1863 });
    events.onStateChange({ data: 5 });
    expect(yt.playVideo).not.toHaveBeenCalled();
    elapsed = 8000;
    visible(.8);
    expect(yt.seekTo).toHaveBeenCalledWith(1868, true);
    expect(yt.playVideo).toHaveBeenCalledTimes(1);
    yt.getCurrentTime.and.returnValue(1868);
    events.onStateChange({ data: 1 });
    events.onStateChange({ data: 2 });
    elapsed = 28000;
    tick(20_000);
    visible(1);
    expect(yt.seekTo).toHaveBeenCalledTimes(1);
    events.onStateChange({ data: 1 });
    expect(yt.seekTo).toHaveBeenCalledWith(1888, true);
    expect(yt.playVideo).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));

  it('catches up once if YouTube spends eight seconds buffering the initial replay', fakeAsync(() => {
    show({ ...youtube, offsetSeconds: 5378, startedAt: -5_378_000 });
    const yt = YouTubePlayer.instances[0];
    const events = yt.options.events;
    events.onReady({ target: yt });
    events.onStateChange({ data: 5 });
    events.onStateChange({ data: 3 });
    elapsed = 8_000;
    tick(8_000);
    expect(yt.seekTo).not.toHaveBeenCalled();
    yt.getCurrentTime.and.returnValue(5378);
    events.onStateChange({ data: 1 });
    events.onStateChange({ data: 3 });
    events.onStateChange({ data: 1 });
    expect(yt.seekTo).toHaveBeenCalledOnceWith(5386, true);
    expect(yt.playVideo).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));

  it('corrects only persistent drift after startup and ignores buffering, paused and expired media', fakeAsync(() => {
    show({ ...youtube, startedAt: 0 });
    const yt = YouTubePlayer.instances[0];
    const events = yt.options.events;
    yt.getCurrentTime.and.returnValue(0);
    events.onReady({ target: yt });
    events.onStateChange({ data: 5 });
    events.onStateChange({ data: 1 });
    const sample = (position: number) => {
      elapsed += 10000;
      yt.getCurrentTime.and.returnValue(position);
      tick(10_000);
    };
    sample(5);
    sample(9);
    expect(yt.seekTo).not.toHaveBeenCalled();
    sample(17);
    expect(yt.seekTo).toHaveBeenCalledOnceWith(30, true);
    events.onStateChange({ data: 3 });
    sample(18);
    sample(19);
    events.onStateChange({ data: 1 });
    sample(20);
    expect(yt.seekTo).toHaveBeenCalledTimes(1);
    events.onStateChange({ data: 2 });
    fixture.componentInstance.tune(true);
    expect(yt.playVideo).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));

  it('uses fresh clock samples for blocked playback and retries muted once without changing the preference', fakeAsync(() => {
    fixture.componentRef.setInput('mutePreference', false);
    show({ ...twitch, startedAt: -300_000 });
    const player = TwitchPlayer.instances[0];
    player.events.get('ready')!();
    expect(player.setMuted).toHaveBeenCalledWith(false);
    player.events.get('blocked')!();
    expect(player.setMuted).toHaveBeenCalledWith(true);
    player.events.get('blocked')!();
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.mutePreference()).toBeFalse();
    elapsed = 31_000;
    show({ ...twitch, startedAt: -301_000, offsetSeconds: 332 });
    expect(TwitchPlayer.instances.length).toBe(1);
    fixture.componentInstance.tune(false);
    expect(player.seek).toHaveBeenCalledWith(332);
    expect(player.play).toHaveBeenCalledTimes(3);
    fixture.destroy();
  }));

  it('keeps native controls and requests normal YouTube replay speed only on the active recording', fakeAsync(() => {
    show(youtube);
    const yt = YouTubePlayer.instances[0];
    expect(yt.options.playerVars).toEqual(jasmine.objectContaining({ controls: 1 }));
    expect(root.querySelector('iframe')!.allow).toContain('autoplay');
    yt.options.events.onPlaybackRateChange({ data: 2, target: yt });
    yt.options.events.onPlaybackRateChange({ data: 1, target: yt });
    show({ ...youtube, kind: 'live', identity: 'live' });
    yt.options.events.onPlaybackRateChange({ data: 1.5, target: yt });
    const live = YouTubePlayer.instances[1];
    live.options.events.onPlaybackRateChange({ data: 2, target: live });
    expect(yt.setPlaybackRate).toHaveBeenCalledOnceWith(1);
    expect(live.setPlaybackRate).not.toHaveBeenCalled();
    fixture.destroy();
  }));

  it('accepts sound during startup, and never replays on a slow start or a late denial', fakeAsync(() => {
    show({ ...youtube, startedAt: 0 });
    const player = YouTubePlayer.instances[0];
    const events = player.options.events;
    events.onReady({ target: player });
    events.onStateChange({ data: 5 });
    events.onStateChange({ data: 3 });
    fixture.componentInstance.tune(false);
    expect(player.unMute).toHaveBeenCalledTimes(1);
    elapsed = 10_000;
    tick(10_000);
    expect(fixture.componentInstance.state()).toBe('delayed');
    expect(player.seekTo).not.toHaveBeenCalled();
    player.getCurrentTime.and.returnValue(10);
    events.onStateChange({ data: 1 });
    events.onAutoplayBlocked();
    expect(fixture.componentInstance.state()).toBe('playing');
    expect(player.mute).toHaveBeenCalledTimes(1);
    expect(player.playVideo).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));

  it('observes native sound changes, and never seeks a live stream even after resume', fakeAsync(() => {
    show({ ...twitch, kind: 'live', id: 'test_channel', offsetSeconds: 0 });
    const player = TwitchPlayer.instances[0];
    player.events.get('ready')!();
    player.events.get('playing')!();
    elapsed = 1000;
    tick(1000);
    expect(fixture.componentInstance.mutePreference()).toBeUndefined();
    player.getMuted.and.returnValue(false);
    tick(1000);
    expect(fixture.componentInstance.mutePreference()).toBeFalse();
    player.events.get('paused')!();
    elapsed = 24000;
    player.events.get('playing')!();
    player.getMuted.and.returnValue(true);
    tick(1000);
    expect(fixture.componentInstance.mutePreference()).toBeTrue();
    expect(player.seek).not.toHaveBeenCalled();
    expect(player.getCurrentTime).not.toHaveBeenCalled();
    fixture.destroy();
  }));

  it('cues the current YouTube replay, recovers from denied playback and retries at the latest offset', fakeAsync(() => {
    show({ ...youtube, offsetSeconds: 300 });
    const first = YouTubePlayer.instances[0];
    const events = first.options.events;
    expect(first.options.playerVars).toEqual(jasmine.objectContaining({ origin: location.origin, autoplay: 0 }));
    events.onReady({ target: first });
    expect(first.cueVideoById).toHaveBeenCalledWith({ videoId: youtube.id, startSeconds: 300 });
    events.onStateChange({ data: 5 });
    events.onAutoplayBlocked();
    fixture.detectChanges();
    expect(fixture.componentInstance.state()).toBe('blocked');
    events.onError({ data: 150 });
    show({ ...youtube, offsetSeconds: 330 });
    expect(root.textContent).toContain('disabled playback');
    expect(root.querySelector('a')?.href).toBe('https://www.youtube.com/watch?v=_abc-123xyz&t=330s');
    expect(YouTubePlayer.instances.length).toBe(1);
    root.querySelector('button')!.click();
    flushMicrotasks();
    const next = YouTubePlayer.instances[1];
    next.options.events.onReady({ target: next });
    expect(next.cueVideoById).toHaveBeenCalledWith({ videoId: youtube.id, startSeconds: 330 });
    next.options.events.onError({ data: 100 });
    fixture.detectChanges();
    expect(root.textContent).toContain('private');
  }));

  it('reports an unresponsive player separately and never constructs links for unsafe input', fakeAsync(() => {
    show(youtube);
    tick(12_000);
    fixture.detectChanges();
    expect(root.textContent).toContain('took too long');
    expect(root.textContent).toContain('Open on YouTube');
    for (const invalid of [{ ...youtube, id: '../abc' }, { ...twitch, id: '123&channel=x' },
      { ...youtube, offsetSeconds: -1 }, { ...twitch, provider: 'invalid' } as unknown as WatchGuideMedia]) {
      show(invalid);
      expect(root.querySelector('iframe, a')).toBeNull();
    }
    expect(TwitchPlayer.instances.length).toBe(0);
    expect(YouTubePlayer.instances.length).toBe(1);
  }));

  it('retains a direct link to the current replay if YouTube reports HTML5 playback error 5', fakeAsync(() => {
    show({ ...youtube, offsetSeconds: 390 });
    YouTubePlayer.instances[0].options.events.onError({ data: 5 });
    fixture.detectChanges();
    expect(root.querySelector('iframe')).toBeNull();
    expect(root.textContent).toContain('Retry player');
    expect(root.querySelector('a')?.href).toBe('https://www.youtube.com/watch?v=_abc-123xyz&t=390s');
  }));

  it('retries a failed SDK request and cancels setup when the user changes channel mid-load', fakeAsync(() => {
    host.Twitch = undefined;
    const scripts: HTMLScriptElement[] = [];
    spyOn(document.head, 'appendChild').and.callFake(<T extends Node>(node: T): T => {
      if (node instanceof HTMLScriptElement) scripts.push(node);
      return node;
    });
    show(twitch);
    expect(scripts[0].src).toBe('https://player.twitch.tv/js/embed/v1.js');
    scripts[0].dispatchEvent(new Event('error'));
    flushMicrotasks();
    fixture.detectChanges();
    expect(root.textContent).toContain('player could not load');
    root.querySelector('button')!.click();
    show({ ...twitch, id: '223456789' });
    expect(scripts.length).toBe(2);
    show({ ...youtube, kind: 'live' });
    const player = YouTubePlayer.instances[0];
    player.options.events.onReady({ target: player });
    expect(player.cueVideoById).not.toHaveBeenCalled();
    host.Twitch = { Player: TwitchPlayer };
    scripts[1].dispatchEvent(new Event('load'));
    flushMicrotasks();
    expect(TwitchPlayer.instances.length).toBe(0);
    expect(player.destroy).not.toHaveBeenCalled();
  }));

  it('waits for YouTube API readiness and ignores a late player cue after teardown', fakeAsync(() => {
    host.YT = undefined;
    const append = spyOn(document.head, 'appendChild').and.callFake(<T extends Node>(node: T) => node);
    show(youtube);
    expect((append.calls.mostRecent().args[0] as HTMLScriptElement).src).toBe('https://www.youtube.com/iframe_api');
    host.YT = { Player: YouTubePlayer };
    (host as Window & { onYouTubeIframeAPIReady(): void }).onYouTubeIframeAPIReady();
    flushMicrotasks();
    const player = YouTubePlayer.instances[0];
    fixture.destroy();
    player.options.events.onReady({ target: player });
    expect(player.cueVideoById).not.toHaveBeenCalled();
    expect(player.destroy).toHaveBeenCalled();
  }));
});
