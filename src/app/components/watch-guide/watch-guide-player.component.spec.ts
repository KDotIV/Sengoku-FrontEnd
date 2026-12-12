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
  pause = jasmine.createSpy('pause');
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
  pauseVideo = jasmine.createSpy('pauseVideo');
  destroy = jasmine.createSpy('destroy');
  constructor(element: HTMLElement, readonly options: {
    playerVars: object;
    events: {
      onReady(event: { target: YouTubePlayer }): void;
      onStateChange(event: { data: number }): void;
      onError(event: { data: number }): void;
      onAutoplayBlocked(): void;
    };
  }) {
    element.replaceWith(document.createElement('iframe'));
    YouTubePlayer.instances.push(this);
  }
}

const twitch: WatchGuideMedia = { provider: 'twitch', kind: 'replay', id: '123456789', identity: 'slot', offsetSeconds: 300 };
const youtube: WatchGuideMedia = { provider: 'youtube', kind: 'replay', id: '_abc-123xyz', identity: 'slot', offsetSeconds: 0 };

describe('Watch Guide player', () => {
  const host = window as Window & { Twitch?: unknown; YT?: unknown };
  let fixture: ComponentFixture<WatchGuidePlayerComponent>;
  let root: HTMLElement;
  let size: DOMRect;
  let oldTwitch: unknown;
  let oldYouTube: unknown;

  beforeEach(() => {
    [oldTwitch, oldYouTube] = [host.Twitch, host.YT];
    host.Twitch = { Player: TwitchPlayer };
    host.YT = { Player: YouTubePlayer };
    TwitchPlayer.instances = [];
    YouTubePlayer.instances = [];
    fixture = TestBed.createComponent(WatchGuidePlayerComponent);
    root = fixture.nativeElement;
    fixture.componentRef.setInput('media', twitch);
    fixture.detectChanges();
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

  it('uses an official manual Twitch VOD and preserves seeks until explicit rejoin', fakeAsync(() => {
    show(twitch);
    const player = TwitchPlayer.instances[0];
    expect(player.options).toEqual({
      width: '100%', height: '100%', video: 'v123456789', time: '0h5m0s',
      autoplay: false, parent: [location.hostname]
    });
    player.events.get('ready')!();
    fixture.detectChanges();
    expect(player.play).not.toHaveBeenCalled();
    expect(player.seek).toHaveBeenCalledOnceWith(300);
    root.querySelector('button')!.click();
    expect(player.play).toHaveBeenCalled();
    player.events.get('blocked')!();
    fixture.detectChanges();
    expect(root.textContent).toContain('Press Play');
    player.events.get('playing')!();
    show({ ...twitch, offsetSeconds: 3661 });
    expect(TwitchPlayer.instances.length).toBe(1);
    expect(root.querySelector('a')?.href).toBe('https://www.twitch.tv/videos/123456789?t=1h1m1s');
    root.querySelector('button')!.click();
    expect(player.pause).toHaveBeenCalled();
    show({ ...twitch, offsetSeconds: 0, identity: 'rejoin' });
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
    expect(root.textContent).toContain('This player needs more space');
    expect(root.textContent).toContain('Open on Twitch');
    size.width = 405;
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
    expect(yt.playVideo).not.toHaveBeenCalled();
  }));

  it('cues the current YouTube replay, recovers from denied playback and retries at the latest offset', fakeAsync(() => {
    show({ ...youtube, offsetSeconds: 300 });
    const first = YouTubePlayer.instances[0];
    const events = first.options.events;
    expect(first.options.playerVars).toEqual(jasmine.objectContaining({ origin: location.origin, autoplay: 0 }));
    events.onReady({ target: first });
    expect(first.cueVideoById).toHaveBeenCalledWith({ videoId: youtube.id, startSeconds: 300 });
    events.onAutoplayBlocked();
    fixture.detectChanges();
    expect(root.textContent).toContain('Press Play');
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
