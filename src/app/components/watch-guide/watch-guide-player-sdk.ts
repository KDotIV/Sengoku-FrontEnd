import { GuideProvider } from '../../services/watch-guide.models';

export interface WatchGuideMedia {
  provider: GuideProvider;
  kind: 'live' | 'replay';
  id: string;
  /** Session or scheduled slot, including the game channel. */
  identity: string;
  offsetSeconds: number;
  /** Both times use performance.now() units, anchored to the Junes response. */
  validUntil: number;
  startedAt?: number;
}

export interface PlayerControls {
  play(): void;
  setMuted(muted: boolean): void;
  getMuted(): boolean;
  getCurrentTime(): number;
  seek(seconds: number): void;
  destroy?(): void;
}

interface PlayerEvents {
  active(): boolean;
  position(): number;
  ready(): void;
  playing(): void;
  buffering(): void;
  paused(): void;
  blocked(): void;
  ended(): void;
  failed(message: string): void;
}

interface TwitchConstructor {
  new (id: string, options: object): PlayerControls & {
    addEventListener(event: string, listener: () => void): void;
  };
  READY: string;
  PLAYING: string;
  PAUSE: string;
  PLAYBACK_BLOCKED: string;
  ENDED: string;
  OFFLINE: string;
}

interface YouTubePlayer {
  cueVideoById(video: { videoId: string; startSeconds: number }): void;
  playVideo(): void;
  setPlaybackRate(rate: number): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getCurrentTime(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  destroy(): void;
}

type PlayerWindow = Window & {
  Twitch?: { Player: TwitchConstructor };
  YT?: { Player: new (element: HTMLElement, options: object) => YouTubePlayer };
  onYouTubeIframeAPIReady?: () => void;
};

const scripts = {
  twitch: 'https://player.twitch.tv/js/embed/v1.js',
  youtube: 'https://www.youtube.com/iframe_api'
};
const pending = new Map<GuideProvider, Promise<void>>();

/** A rapid channel switch can request the same SDK while its script is still loading. */
export function loadPlayerSdk(provider: GuideProvider): Promise<void> {
  const host = window as PlayerWindow;
  const loaded = () => !!(provider === 'twitch' ? host.Twitch?.Player : host.YT?.Player);
  if (loaded()) return Promise.resolve();
  const existing = pending.get(provider);
  if (existing) return existing;

  const request = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const previous = host.onYouTubeIframeAPIReady;
    const ready = () => {
      finish();
      previous?.();
    };
    const finish = () => {
      clearTimeout(timeout);
      if (host.onYouTubeIframeAPIReady === ready) host.onYouTubeIframeAPIReady = previous;
      script.onload = script.onerror = null;
      if (loaded()) resolve();
      else {
        script.remove();
        reject(new Error('Player SDK unavailable'));
      }
    };
    const timeout = setTimeout(finish, 10_000);
    if (provider === 'youtube') host.onYouTubeIframeAPIReady = ready;
    else script.onload = finish;
    script.onerror = finish;
    script.src = scripts[provider];
    script.referrerPolicy = 'strict-origin-when-cross-origin';
    document.head.appendChild(script);
  }).finally(() => pending.delete(provider));
  pending.set(provider, request);
  return request;
}

function twitchTime(s: number): string {
  return `${Math.floor(s / 3600)}h${Math.floor(s / 60) % 60}m${s % 60}s`;
}

export function providerLink({ provider, kind, id, offsetSeconds }: WatchGuideMedia): string {
  if (provider === 'twitch') {
    return kind === 'live' ? `https://www.twitch.tv/${id}` :
      `https://www.twitch.tv/videos/${id}?t=${twitchTime(offsetSeconds)}`;
  }
  return `https://www.youtube.com/watch?v=${id}` + (kind === 'replay' ? `&t=${offsetSeconds}s` : '');
}

const youtubeErrors: Record<number, string> = {
  2: 'YouTube rejected this video ID.',
  5: 'YouTube couldn’t start playback in this browser (error 5).',
  100: 'This video is private or has been removed.',
  101: 'The owner has disabled playback on other sites.',
  150: 'The owner has disabled playback on other sites.',
  153: 'YouTube could not identify this site.'
};

let playerNumber = 0;

// Preserve provider permissions, including any explicit autoplay restriction.
function delegateAutoplay(mount: HTMLElement): void {
  const frame = mount.querySelector('iframe');
  if (frame && !/(?:^|;)\s*autoplay(?:\s|;|$)/i.test(frame.allow)) {
    frame.allow = frame.allow ? frame.allow + '; autoplay' : 'autoplay';
  }
}

/** The provider owns the whole frame, including its native controls and fullscreen. */
export function createPlayer(mount: HTMLElement, media: WatchGuideMedia, events: PlayerEvents): PlayerControls {
  const host = window as PlayerWindow;
  const element = document.createElement('div');
  element.id = 'watch-player-' + ++playerNumber;
  element.style.width = element.style.height = '100%';
  mount.replaceChildren(element);
  const size = { width: '100%', height: '100%' };
  const { id, kind, offsetSeconds } = media;
  const whenActive = (callback: () => void) => () => {
    if (events.active()) callback();
  };
  if (media.provider === 'twitch') {
    const Player = host.Twitch!.Player;
    const player = new Player(element.id, {
      ...size, parent: [location.hostname], autoplay: false, muted: true,
      ...(kind === 'live' ? { channel: id } : { video: 'v' + id, time: twitchTime(offsetSeconds) })
    });
    delegateAutoplay(mount);
    player.addEventListener(Player.READY, whenActive(events.ready));
    player.addEventListener(Player.PLAYING, whenActive(events.playing));
    player.addEventListener(Player.PAUSE, whenActive(events.paused));
    player.addEventListener(Player.PLAYBACK_BLOCKED, whenActive(events.blocked));
    player.addEventListener(Player.ENDED, whenActive(events.ended));
    if (kind === 'live') player.addEventListener(Player.OFFLINE, whenActive(events.ended));
    return player;
  }

  let waitingForCue = false;
  const player = new host.YT!.Player(element, {
    ...size, videoId: id, host: 'https://www.youtube-nocookie.com',
    playerVars: { origin: location.origin, autoplay: 0, playsinline: 1, controls: 1 },
    events: {
      onReady: ({ target }: { target: YouTubePlayer }) => {
        if (!events.active()) return;
        if (kind === 'replay') {
          // onReady means the API accepts commands. The asynchronous cue can
          // cancel a playVideo() issued before YouTube reaches CUED (state 5).
          waitingForCue = true;
          try {
            target.cueVideoById({ videoId: id, startSeconds: events.position() });
          } catch {
            events.failed('YouTube could not load this replay.');
          }
          return;
        }
        events.ready();
      },
      onStateChange: ({ data }: { data: number }) => {
        if (!events.active()) return;
        if (data === 5 && waitingForCue) {
          waitingForCue = false;
          events.ready();
        }
        if (data === 0) events.ended();
        if (data === 1) events.playing();
        if (data === 2) events.paused();
        if (data === 3) events.buffering();
      },
      onPlaybackRateChange: ({ data, target }: { data: number; target: YouTubePlayer }) => {
        if (events.active() && kind === 'replay' && data !== 1) target.setPlaybackRate(1);
      },
      onAutoplayBlocked: whenActive(events.blocked),
      onError: ({ data }: { data: number }) => {
        if (events.active()) events.failed(youtubeErrors[data] ?? 'YouTube playback failed.');
      }
    }
  });
  delegateAutoplay(mount);
  return {
    play: () => player.playVideo(),
    setMuted: muted => muted ? player.mute() : player.unMute(),
    getMuted: () => player.isMuted(),
    getCurrentTime: () => player.getCurrentTime(),
    seek: seconds => player.seekTo(seconds, true),
    destroy: () => player.destroy()
  };
}
