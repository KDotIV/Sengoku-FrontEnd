import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { HomeComponent } from './home.component';
import { UserService } from '../../services/user.service';
import { LeagueService } from '../../services/league.service';
import { PlayerBracketService } from '../../services/player-bracket.service';

describe('Feature landing page', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HomeComponent], providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: UserService, useValue: { account: signal(null) } },
      { provide: LeagueService, useValue: { queryAvailableLeagues: () => of([]) } },
      { provide: PlayerBracketService, useValue: {} }
    ] }).compileComponents();
  });
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows three distinct feature previews with working route links', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.feature-grid > article').length).toBe(3);
    const links = [...fixture.nativeElement.querySelectorAll('.feature-link')] as HTMLAnchorElement[];
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/tournament-finder', '/leaderboards', '/bracket-runner']);
    expect(fixture.nativeElement.querySelector('.watch-preview-link').getAttribute('href')).toBe('/watch-guide');
  });

  it('ignores repeat ZIP submissions for 400 ms while allowing a different ZIP immediately', async () => {
    const fixture = TestBed.createComponent(HomeComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await fixture.whenStable();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#preview-zip');
    const form: HTMLFormElement = fixture.nativeElement.querySelector('.finder form');
    const submit = (zip: string) => {
      input.value = zip;
      input.dispatchEvent(new Event('input'));
      form.dispatchEvent(new Event('submit', { cancelable: true }));
    };
    const request = (zip: string) => http.expectOne(req =>
      req.url.endsWith('/events/QueryEventsByLocation') && req.params.get('RegionId') === zip);
    const clock = spyOn(performance, 'now').and.returnValue(0);
    submit('10001');
    request('10001').flush([{ eventName: 'Weekly' }]);
    clock.and.returnValue(399);
    submit('10001');
    http.expectNone(() => true);
    expect(fixture.componentInstance.events[0].eventName).toBe('Weekly');
    clock.and.returnValue(400);
    submit('10001');
    request('10001').flush([]);
    submit('10002');
    request('10002').flush(null, { status: 429, statusText: 'Too Many Requests' });
    expect(fixture.componentInstance.eventError).toContain('Too many requests');
    expect(fixture.componentInstance.finding).toBeFalse();
  });
});
