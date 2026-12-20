import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AppComponent } from './app.component';
import { AccountIdentity, UserService } from './services/user.service';

describe('TV_FGC Admin navigation', () => {
  it('tracks the current admin session and hides the link in the player-only view', () => {
    const account = signal<AccountIdentity | null>(null);
    const users = { account, initialize: () => of(null), ready: () => true, sessionError: () => '' };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: UserService, useValue: users }] });
    const fixture = TestBed.createComponent(AppComponent);
    const link = () => {
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).querySelector('nav a[href="/admin/tv-fgc"]');
    };
    expect(link()).toBeNull();
    const admin = { userId: 1, playerId: 2, userName: 'Local admin', isAdmin: true };
    account.set(admin);
    expect(link()?.textContent).toContain('TV_FGC Admin');
    account.set({ ...admin, isAdmin: false });
    expect(link()).toBeNull();
    account.set({ ...admin, isAdmin: 'true' as unknown as boolean });
    expect(link()).toBeNull();
    account.set({ ...admin, userId: 0 });
    expect(link()).toBeNull();
    account.set(admin);
    fixture.componentInstance.playerOnly = true;
    expect(link()).toBeNull();
  });
});

describe('Support banners in the main navigation', () => {
  it('keeps Patreon and the direct donation notice before the guest and account controls', () => {
    const account = signal<AccountIdentity | null>(null);
    const users = { account, initialize: () => of(null), ready: () => true, sessionError: () => '' };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: UserService, useValue: users }] });
    const fixture = TestBed.createComponent(AppComponent);
    const root: HTMLElement = fixture.nativeElement;
    for (const signedIn of [false, true]) {
      account.set(signedIn ? { userId: 1, playerId: 2, userName: 'Test viewer', isAdmin: false } : null);
      fixture.detectChanges();
      const nav = root.querySelector('nav')!;
      const patreon = nav.querySelector<HTMLAnchorElement>('a.patreon')!;
      expect(patreon.href).toBe('https://www.patreon.com/17308860/join');
      expect(patreon.target).toBe('_blank');
      expect(patreon.relList.contains('noopener')).toBeTrue();
      expect(patreon.getAttribute('aria-label')).toBe('Support us on Patreon (opens in a new tab)');
      expect(patreon.querySelector('img')?.alt).toBe('Support us on Patreon');
      expect(patreon.parentElement?.previousElementSibling?.lastElementChild?.textContent).toContain('Co-Ops');
      const notice = patreon.nextElementSibling as HTMLElement;
      expect(notice.textContent).toContain('Direct donations');
      expect(notice.textContent).toContain('Coming soon');
      expect(notice.tabIndex).toBe(-1);
      expect(notice.querySelector('a,button')).toBeNull();
      expect(patreon.parentElement?.nextElementSibling?.textContent).toContain(signedIn ? 'Test viewer' : 'Register');
    }
    fixture.componentInstance.playerOnly = true;
    fixture.detectChanges();
    expect(root.querySelector('nav')).toBeNull();
  });
});
