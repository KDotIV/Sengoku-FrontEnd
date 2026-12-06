import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { defer, map, Observable } from 'rxjs';
import { environment } from '../../environments/environment-api';
import { UserService } from './user.service';
import { VipChannel, VipSource, validVipSource } from './vip-sources.models';

@Injectable({ providedIn: 'root' })
export class VipSourcesService {
  private readonly path = '/admin/vip-sources';
  constructor(private readonly users: UserService, private readonly http: HttpClient) {}

  list(): Observable<VipSource[]> {
    return this.users.authenticatedGet<unknown>(this.path).pipe(map(value => {
      if (!Array.isArray(value) || value.length > 100 || !value.every(source => validVipSource(source) && source.version > 0) ||
          new Set(value.map(source => source.key)).size !== value.length) {
        throw new Error('The VIP registry response was incomplete. Reload before making a change.');
      }
      return value as VipSource[];
    }));
  }

  save(source: VipSource): Observable<VipSource> {
    return defer(() => {
      if (!validVipSource(source) || source.version === 2147483647) {
        throw new Error('Provide a complete VIP source with a valid key and editable version.');
      }
      // Send only the published definition, never account/role/gateway fields.
      const body: VipSource = {
        key: source.key, name: source.name, kind: source.kind, externalId: source.externalId,
        timeZone: source.timeZone, enabled: source.enabled, version: source.version,
        windows: source.windows.map(window => ({ dayOfWeek: window.dayOfWeek, startsAt: window.startsAt,
          durationMinutes: window.durationMinutes, gameId: window.gameId ?? null }))
      };
      return this.users.protectedPut<unknown>(this.path + '/' + encodeURIComponent(body.key), body).pipe(map(value => {
        if (!validVipSource(value) || value.key !== body.key || value.version !== body.version + 1) {
          throw new Error('The saved VIP source could not be confirmed. Reload the registry before trying again.');
        }
        return value;
      }));
    });
  }

  channels(): Observable<VipChannel[]> {
    return defer(() => {
      const origin = environment.junesApiUrl;
      if (!origin) throw new Error('The public Junes API address has not been configured.');
      let url: URL;
      try { url = new URL(origin); } catch { throw new Error('The public Junes API address is invalid.'); }
      if (url.protocol !== 'https:' || url.origin !== origin || url.username || url.password) {
        throw new Error('The public Junes API address must be an HTTPS origin without a path.');
      }
      // Public catalogue: no Provider session cookie, CSRF or service credentials.
      return this.http.get<unknown>(origin + '/api/tv/channels', { withCredentials: false }).pipe(map(value => {
        if (!Array.isArray(value) || !value.every(channel => channel && typeof channel === 'object' &&
            Number.isSafeInteger(channel.gameId) && channel.gameId > 0 && channel.gameId <= 2147483647 &&
            typeof channel.name === 'string' && channel.name.trim().length > 0) ||
            new Set(value.map(channel => channel.gameId)).size !== value.length) {
          throw new Error('The Junes game catalogue could not be read. Try loading it again.');
        }
        return value as VipChannel[];
      }));
    });
  }
}
