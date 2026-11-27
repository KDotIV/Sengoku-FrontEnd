import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { FeedPreviewComponent } from './feed-preview.component';
import { FeedsService } from '../../services/feeds.service';
import { EventFeedPreview } from '../../services/feeds.models';
import { feedOptions, testFeed, testPreview } from './feeds.test-data';

describe('Feed previews', () => {
  function setup() {
    const feeds = jasmine.createSpyObj<FeedsService>('feeds', ['preview']);
    feeds.preview.and.returnValue(of(testPreview));
    TestBed.configureTestingModule({ imports: [FeedPreviewComponent], providers: [{ provide: FeedsService, useValue: feeds }] });
    const fixture = TestBed.createComponent(FeedPreviewComponent);
    fixture.componentRef.setInput('feed', testFeed); fixture.componentRef.setInput('options', feedOptions); fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, feeds };
  }
  it('groups each selected game with all brackets, retaining unknown counts and blank times', () => {
    const { component, fixture } = setup();
    expect(component.groups.map(group => group.id)).toEqual([33945, 48548]);
    expect(component.groups[0].events[0].brackets.length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('current entrants: ?');
    expect(fixture.nativeElement.querySelectorAll('article time:empty').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('article a').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('More editions match');
  });
  it('suppresses out-of-range times and falls back when artwork is unknown or missing', () => {
    const { component, fixture } = setup();
    const event = testPreview.events[0];
    expect(component.bracketTime(event, { ...event.brackets[0], startTimeUtc: '2027-01-01T00:00:00Z' })).toBeNull();
    expect(component.header(17)).toBe('/assets/game-headers/17.jpg');
    expect(component.header(99999)).toBeNull();
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error')); fixture.detectChanges();
    expect(component.header(33945)).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Guilty Gear Strive');
    expect(component.signup('https://evil.test')).toBeNull();
  });
  it('cancels stale previews when the selected feed changes or the screen closes', () => {
    const { component, feeds, fixture } = setup();
    const pending = new Subject<EventFeedPreview>();
    feeds.preview.and.returnValue(pending); component.refresh();
    expect(pending.observed).toBeTrue();
    fixture.destroy(); expect(pending.observed).toBeFalse();
  });
});
