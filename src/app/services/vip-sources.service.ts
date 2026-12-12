import { Injectable } from '@angular/core';
import { defer, map, Observable } from 'rxjs';
import { UserService } from './user.service';
import { VipChannel, VipSource, validVipSource } from './vip-sources.models';
import { WatchGuideService } from './watch-guide.service';

@Injectable({ providedIn: 'root' })
export class VipSourcesService {
  private readonly path = '/admin/vip-sources';
  constructor(private readonly users: UserService, private readonly guide: WatchGuideService) {}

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
    return this.guide.channels();
  }
}
