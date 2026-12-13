import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment-api';
import { EventLocationService } from './event-location.service';

describe('Tournament Finder public searches', () => {
  let api: EventLocationService;
  let http: HttpTestingController;
  const url = environment.apiUrl + '/events/QueryEventsByLocation';
  const request = () => http.expectOne(req => req.method === 'GET' && req.url === url);

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(EventLocationService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('shares matching in-flight searches across callers and fetches fresh results after completion', () => {
    const names: string[] = [];
    const search = () => api.queryEventsByLocation('10001', [17], ['local'])
      .subscribe(rows => names.push(rows[0].eventName));
    search();
    search();
    request().flush([{ eventName: 'Weekly' }]);
    expect(names).toEqual(['Weekly', 'Weekly']);
    search();
    request().flush([{ eventName: 'Monthly' }]);
    expect(names).toEqual(['Weekly', 'Weekly', 'Monthly']);
  });

  it('keeps simultaneous searches independent by ZIP, game filters, priority and page size', () => {
    const results: string[] = [];
    const search = (zip: string, games: number[], priority = 'local', size = 50) =>
      api.queryEventsByLocation(zip, games, [priority], size).subscribe(rows => results.push(rows[0].eventName));
    search('10001', [17]);
    search('10002', [17]);
    search('10001', [17, 49783]);
    search('10001', [17], 'default');
    search('10001', [17], 'local', 10);
    const pending = http.match(req => req.url === url);
    expect(pending.length).toBe(5);
    for (const item of pending) {
      const params = item.request.params;
      item.flush([{ eventName: [params.get('RegionId'), params.getAll('GameIds')!.join(','),
        params.get('Priority'), params.get('PerPage')].join('/') }]);
    }
    expect(results).toEqual([
      '10001/17/local/50', '10002/17/local/50', '10001/17,49783/local/50',
      '10001/17/default/50', '10001/17/local/10'
    ]);
  });

  it('cancels only after the final listener leaves and permits a new subscription', () => {
    const search = api.queryEventsByLocation('10001', [], ['local']);
    const first = search.subscribe();
    const second = search.subscribe();
    const pending = request();
    first.unsubscribe();
    expect(pending.cancelled).toBeFalse();
    second.unsubscribe();
    expect(pending.cancelled).toBeTrue();
    search.subscribe();
    request().flush([]);
  });

  it('honors a 429 across different filters until Retry-After elapses without replaying requests', () => {
    const clock = spyOn(performance, 'now').and.returnValue(100);
    const errors: number[] = [];
    const error = (response: HttpErrorResponse) => errors.push(response.status);
    api.queryEventsByLocation('10001', [], ['local']).subscribe({ error });
    request().flush(null, { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '2' } });
    const changed = api.queryEventsByLocation('10002', [49783], ['default']);
    clock.and.returnValue(2099);
    changed.subscribe({ error });
    expect(errors).toEqual([429, 429]);
    http.expectNone(() => true);
    clock.and.returnValue(2100);
    changed.subscribe();
    request().flush([]);
  });
});
