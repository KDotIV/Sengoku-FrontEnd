import { expect, Page } from '@playwright/test';
import type { ChannelGuide, GuideChannel } from '../../src/app/services/watch-guide.models';

const guideQuery = '?missedStart=1&corrections=2';
export const guideRequest = (gameId: number) => `**/channels/${gameId}/guide${guideQuery}`;

export async function afterGuide(target: Page, gameId: number) {
  const response = await target.waitForResponse(guideRequest(gameId));
  await response.finished();
  // Allow the app to render before checking decisions that can leave the previous content unchanged.
  await target.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

// Synthetic provider controls exercise the browser lifecycle without loading third-party media.
function installPlayers() {
  class Media {
    frame = document.createElement('iframe');
    position = 0;
    started?: number;
    setMuted(value: boolean) { this.frame.dataset['muted'] = String(value); }
    getMuted() { return this.frame.dataset['muted'] === 'true'; }
    getCurrentTime() {
      return this.position + (this.started === undefined ? 0 : (performance.now() - this.started) / 1000);
    }
    seek(seconds: number) {
      this.position = seconds;
      if (this.started !== undefined) this.started = performance.now();
      this.frame.dataset['position'] = String(seconds);
    }
    start() {
      const mute = this.getMuted();
      const block = document.documentElement.dataset['block'];
      const attempts = this.frame.dataset['attempts'];
      this.frame.dataset['attempts'] = (attempts ? attempts + ',' : '') + (mute ? 'muted' : 'audible');
      if (block === 'all' || (block === 'sound' && !mute)) return false;
      this.started ??= performance.now();
      this.frame.dataset['playing'] = 'true';
      return true;
    }
    stop() {
      this.position = this.getCurrentTime();
      this.started = undefined;
      this.frame.dataset['playing'] = 'false';
    }
    destroy() { this.frame.remove(); }
  }
  class Twitch extends Media {
    static READY = 'ready';
    static PLAYING = 'playing';
    static PAUSE = 'pause';
    static ENDED = 'ended';
    static PLAYBACK_BLOCKED = 'blocked';
    static OFFLINE = 'offline';
    listeners = new Map<string, () => void>();
    constructor(id: string, options: { channel?: string; video?: string; time?: string; muted?: boolean }) {
      super();
      this.setMuted(!!options.muted);
      this.frame.dataset['media'] = options.channel ?? options.video;
      this.frame.dataset['time'] = options.time ?? '';
      document.getElementById(id)!.appendChild(this.frame);
      queueMicrotask(() => this.listeners.get('ready')?.());
    }
    addEventListener(key: string, fn: () => void) { this.listeners.set(key, fn); }
    play() { this.listeners.get(this.start() ? 'playing' : 'blocked')?.(); }
    pause() { this.stop(); this.listeners.get('pause')?.(); }
  }
  class YouTube extends Media {
    constructor(element: HTMLElement, private options: { videoId: string; events: {
      onReady(event: {target: YouTube}): void; onError(event: {data: number}): void;
      onAutoplayBlocked(): void; onStateChange(event: {data: number}): void;
    } }) {
      super();
      this.frame.dataset['media'] = options.videoId;
      element.replaceWith(this.frame);
      this.frame.addEventListener('synthetic-denial', () => options.events.onError({ data: 150 }));
      this.frame.addEventListener('synthetic-pause', () => this.pauseVideo());
      this.frame.addEventListener('synthetic-resume', () => this.playVideo());
      queueMicrotask(() => options.events.onReady({ target: this }));
    }
    mute() { this.setMuted(true); }
    unMute() { this.setMuted(false); }
    isMuted() { return this.getMuted(); }
    cueVideoById(video: { startSeconds: number }) {
      // A real cue finishes asynchronously and can undo an early playVideo().
      queueMicrotask(() => {
        this.stop();
        this.seek(video.startSeconds);
        this.options.events.onStateChange({ data: 5 });
      });
    }
    seekTo(seconds: number) { this.seek(seconds); }
    playVideo() {
      if (this.start()) this.options.events.onStateChange({ data: 1 });
      else this.options.events.onAutoplayBlocked();
    }
    pauseVideo() { this.stop(); this.options.events.onStateChange({ data: 2 }); }
  }
  Object.assign(window, { Twitch: { Player: Twitch }, YT: { Player: YouTube } });
}

export async function interceptViewers(page: Page, port: 4281 | 4282, channels: GuideChannel[],
                                       guideFor: (gameId: number) => ChannelGuide | undefined) {
  const data = {
    channels, rosterError: false,
    catalogueReads: 0, reads: [] as number[], popupReads: [] as number[], errors: [] as string[]
  };
  // Cover the first pop-out navigation and its player before the new page loads.
  const context = page.context();
  context.on('weberror', error => data.errors.push(error.error().message));
  await context.addInitScript(installPlayers);
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.origin !== 'http://127.0.0.1:' + port) return route.abort();
    if (path === '/api/user/Session' && request.frame().page() === page) return route.fulfill({ status: 401, json: {} });
    if (path === '/api/leagues/GetAvailableLeagues') return route.fulfill({ json: [] });
    if (!/^\/(?:api|junes|internal)(?:\/|$)/.test(path)) return route.continue();
    expect(request.method()).toBe('GET');
    for (const key of ['authorization', 'x-csrf-token', 'x-junes-admin-key']) expect(request.headers()[key]).toBeUndefined();
    if (path === '/junes/api/tv/channels') {
      if (request.frame().page() === page) data.catalogueReads++;
      return route.fulfill({ status: data.rosterError ? 503 : 200, json: data.channels });
    }
    const match = path.match(/^\/junes\/api\/tv\/channels\/(\d+)\/guide$/);
    if (!match) { data.errors.push(path); return route.abort(); }
    expect(url.search).toBe(guideQuery);
    const gameId = Number(match[1]);
    if (request.frame().page() === page) data.reads.push(gameId);
    else data.popupReads.push(gameId);
    const guide = guideFor(gameId);
    return guide ? route.fulfill({ json: guide }) : route.fulfill({ status: 503, json: {} });
  });
  return data;
}
