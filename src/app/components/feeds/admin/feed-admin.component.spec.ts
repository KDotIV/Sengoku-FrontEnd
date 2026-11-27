import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { UserService, AccountIdentity } from '../../../services/user.service';
import { FeedsService } from '../../../services/feeds.service';
import { EventFeedDefinition } from '../../../services/feeds.models';
import { feedOptions, testFeed } from '../feeds.test-data';
import { FeedAdminComponent } from './feed-admin.component';
import { AdminFeedEditorComponent } from './admin-feed-editor.component';
import { By } from '@angular/platform-browser';

describe('Feed administration access', () => {
  function setup(isAdmin: boolean | null) {
    const users = { ready: signal(true), account: signal<AccountIdentity | null>(isAdmin === null ? null : { userId: 1, playerId: 2, userName: 'Local', isAdmin }), restoreSession: jasmine.createSpy() };
    const feeds = jasmine.createSpyObj<FeedsService>('feeds', ['getOptions', 'listDefinitions', 'listMajorCalendar', 'updateDefinition']);
    feeds.getOptions.and.returnValue(of({ ...feedOptions, schedules: [{ id: 'OnInsert', name: 'On insert', defaultIntervalHours: null, requiresUtcTime: false }] }));
    feeds.listDefinitions.and.returnValue(of([testFeed])); feeds.listMajorCalendar.and.returnValue(of([]));
    TestBed.configureTestingModule({ imports: [FeedAdminComponent], providers: [provideRouter([]), { provide: UserService, useValue: users }, { provide: FeedsService, useValue: feeds }] });
    const fixture = TestBed.createComponent(FeedAdminComponent); fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, users, feeds };
  }
  it('makes no admin requests for anonymous or regular users visiting the route directly', () => {
    const { fixture, users, feeds } = setup(null);
    expect(fixture.nativeElement.textContent).toContain('Sign in with an administrator');
    users.account.set({ userId: 1, playerId: 2, userName: 'Regular', isAdmin: false }); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Administrator access is required');
    expect(feeds.getOptions).not.toHaveBeenCalled(); expect(feeds.listDefinitions).not.toHaveBeenCalled();
  });
  it('hides all privileged controls on a server 403 and only reopens after an explicit session check', () => {
    const { fixture, component, feeds, users } = setup(true);
    component.tab = 'calendar'; feeds.listMajorCalendar.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    fixture.detectChanges(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-major-calendar-admin')).toBeNull();
    expect(component.access.allowed()).toBeFalse();
    feeds.listMajorCalendar.and.returnValue(of([])); users.restoreSession.and.returnValue(of(users.account()));
    component.recheck(); fixture.detectChanges(); expect(component.access.allowed()).toBeTrue();
  });
  it('destroys drafts and pending requests when another admin account replaces the current account', () => {
    const { fixture, users, feeds } = setup(true);
    const editor = fixture.debugElement.query(By.directive(AdminFeedEditorComponent)).componentInstance as AdminFeedEditorComponent;
    editor.select(testFeed); editor.draft.name = 'Private unsaved draft';
    const pending = new Subject<EventFeedDefinition>(); feeds.updateDefinition.and.returnValue(pending); editor.save();
    expect(pending.observed).toBeTrue();
    users.account.set({ userId: 9, playerId: 10, userName: 'Another admin', isAdmin: true }); fixture.detectChanges();
    expect(pending.observed).toBeFalse();
    const replacement = fixture.debugElement.query(By.directive(AdminFeedEditorComponent)).componentInstance;
    expect(replacement).not.toBe(editor); expect(replacement.draft.name).toBe('');
    users.account.set({ userId: 9, playerId: 10, userName: 'Regular now', isAdmin: false }); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-admin-feed-editor')).toBeNull();
  });
});
