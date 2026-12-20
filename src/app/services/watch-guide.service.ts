import { HttpBackend, HttpClient, HttpXhrBackend } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { defer, map, Observable } from 'rxjs';
import { environment } from '../../environments/environment-api';
import { PublicReads } from '../shared/public-reads';
import { readChannelGuide } from './watch-guide-contract';
import { ChannelGuide, GuideChannel } from './watch-guide.models';
import { ChannelWeek, readChannelWeek } from './watch-week-contract';

/** Display-only schedules. The local proxy only supports catalogue and guide reads. */
export const WATCH_WEEK_ENABLED = new InjectionToken<boolean>('WATCH_WEEK_ENABLED', {
  providedIn: 'root', factory: () => environment.watchWeekEnabled
});

function channelsUrl(): string {
  const origin = environment.junesApiUrl;
  if (!environment.production && origin === '/junes') return '/junes/api/tv/channels';
  if (!origin) throw new Error('The public Junes API address has not been configured.');
  let url: URL;
  try { url = new URL(origin); } catch { throw new Error('The public Junes API address is invalid.'); }
  if (url.protocol !== 'https:' || url.origin !== origin || url.username || url.password) {
    throw new Error('The public Junes API address must be an HTTPS origin without a path.');
  }
  return origin + '/api/tv/channels';
}

function gameIdValid(id: number): boolean {
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
}

/** Anonymous, read-only Junes endpoints shared by the viewer and the VIP game picker. */
@Injectable({ providedIn: 'root' })
export class WatchGuideService {
  readonly weekEnabled = inject(WATCH_WEEK_ENABLED);
  private readonly reads = new PublicReads(inject(HttpClient), true);
  // XHR has no credentials: 'omit' option. The development proxy strips same-origin cookies.
  private readonly options = {
    withCredentials: false as const, credentials: inject(HttpBackend) instanceof HttpXhrBackend ? undefined : 'omit' as const,
    timeout: 10_000
  };

  retryInMs(): number { return this.reads.retryInMs(); }

  channels(): Observable<GuideChannel[]> {
    return defer(() => this.reads.get<unknown>(channelsUrl(), this.options)).pipe(map(value => {
      if (!Array.isArray(value) || !value.every(channel => channel && gameIdValid(channel.gameId) &&
          typeof channel.name === 'string' && channel.name.trim().length > 0) ||
          new Set(value.map(channel => channel.gameId)).size !== value.length) {
        throw new Error('The Junes game catalogue could not be read. Try loading it again.');
      }
      return value as GuideChannel[];
    }));
  }

  guide(gameId: number): Observable<ChannelGuide> {
    return defer(() => {
      if (!gameIdValid(gameId)) throw new Error('Choose a valid Junes channel.');
      return this.reads.get<unknown>(channelsUrl() + '/' + gameId + '/guide?missedStart=1&corrections=2', this.options);
    }).pipe(map(value => readChannelGuide(value, gameId)));
  }

  week(gameId: number): Observable<ChannelWeek> {
    return defer(() => {
      if (!this.weekEnabled) throw new Error('Weekly schedules are disabled.');
      if (!gameIdValid(gameId)) throw new Error('Choose a valid Junes channel.');
      return this.reads.get<unknown>(channelsUrl() + '/' + gameId + '/schedule', this.options);
    }).pipe(map(value => readChannelWeek(value, gameId)));
  }
}
