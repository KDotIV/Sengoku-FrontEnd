import { TestBed } from '@angular/core/testing';
import { GameBadgeComponent } from './game-badge.component';

describe('Bracket game badges', () => {
  function badge(gameId: number, name: string, enteredEvents = 14) {
    const fixture = TestBed.createComponent(GameBadgeComponent);
    fixture.componentRef.setInput('gameId', gameId);
    fixture.componentRef.setInput('name', name);
    fixture.componentRef.setInput('enteredEvents', enteredEvents);
    fixture.detectChanges();
    return fixture;
  }

  it('uses the exact game identity and reports participation without a derived skill rating', () => {
    const fixture = badge(43868, 'SF6');
    const dom: HTMLElement = fixture.nativeElement;
    expect(dom.querySelector('img')?.getAttribute('src')).toBe('/TournamentCards/SF6header.jpg');
    expect(dom.querySelector('img')?.alt).toBe('');
    expect(dom.textContent).toContain('Street Fighter 6');
    expect(dom.textContent).toContain('14 events entered');
    fixture.destroy();
  });

  it('does not borrow artwork for unknown IDs or request provider-only artwork', () => {
    for (const [id, name, expectedName] of [[999999, 'Street Fighter 6', 'Street Fighter 6'], [999999, '', 'Game 999999'], [17, 'Tekken 7', 'Tekken 7']] as const) {
      const fixture = badge(id, name, 1);
      const dom: HTMLElement = fixture.nativeElement;
      expect(dom.querySelector('img')).toBeNull();
      expect(dom.textContent).toContain(expectedName);
      expect(dom.textContent).toContain('1 event entered');
      fixture.destroy();
    }
  });

  it('preserves the game and count on image failure and can show the next game', () => {
    const fixture = badge(43868, 'SF6');
    const dom: HTMLElement = fixture.nativeElement;
    dom.querySelector('img')!.dispatchEvent(new Event('error')); fixture.detectChanges();
    expect(dom.querySelector('img')).toBeNull();
    expect(dom.textContent).toContain('Street Fighter 6');
    expect(dom.textContent).toContain('14 events entered');
    fixture.componentRef.setInput('gameId', 49783);
    fixture.componentRef.setInput('name', 'Tekken 8'); fixture.detectChanges();
    expect(dom.querySelector('img')?.getAttribute('src')).toBe('/TournamentCards/T8header.png');
    fixture.destroy();
  });
});
