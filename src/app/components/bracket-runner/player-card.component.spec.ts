import { TestBed } from '@angular/core/testing';
import { PlayerCardComponent } from './player-card.component';
import { SnapshotViewComponent } from './snapshot-view.component';
import { opponentContext, pathGroups } from './snapshot-path';
import { testPlayer, testSnapshot } from '../../services/bracket-snapshot.test-data';

describe('Portrait dossier cards and opponent context', () => {
  it('keeps tracked and competitor games visible while placements and history dates start collapsed at every size', () => {
    for (const banner of [false, true]) for (const compact of [false, true]) {
      const fixture = TestBed.createComponent(PlayerCardComponent);
      fixture.componentRef.setInput('player', testPlayer());
      fixture.componentRef.setInput('banner', banner);
      fixture.componentRef.setInput('compact', compact); fixture.detectChanges();
      const dom: HTMLElement = fixture.nativeElement;
      const history = dom.querySelector('details')!;
      expect(history.open).toBeFalse();
      expect(dom.querySelector('.summary-games .games')).not.toBeNull();
      expect(history.querySelector('.games')).toBeNull();
      expect(history.querySelector('.placements li')).not.toBeNull();
      expect(history.querySelector('footer')?.textContent).toContain('History as of');
      fixture.destroy();
    }
  });
  it('shows supplied results, real field size, history date, and Start.gg links', () => {
    const fixture = TestBed.createComponent(PlayerCardComponent);
    fixture.componentRef.setInput('player', testPlayer()); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('ol li').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('128 entrants');
    expect(fixture.nativeElement.textContent).toContain('History as of');
    expect(fixture.nativeElement.querySelector('a').href).toContain('start.gg/tournament/');
    expect(fixture.nativeElement.textContent).not.toContain('Selected player'); fixture.destroy();
  });
  it('falls back after image failure and distinguishes unavailable from empty history', () => {
    const fixture = TestBed.createComponent(PlayerCardComponent);
    fixture.componentRef.setInput('player', { ...testPlayer(), profileImageUrl: 'https://example.test/avatar.png' }); fixture.detectChanges();
    fixture.nativeElement.querySelector('.portrait img').dispatchEvent(new Event('error')); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.portrait img')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-bracket-game-badge img')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Profile image unavailable"]')).not.toBeNull();
    fixture.componentRef.setInput('player', { ...testPlayer(), historyStatus: 'Unavailable' }); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('History unavailable');
    fixture.componentRef.setInput('player', { ...testPlayer(), topGames: [], bestPlacements: [] }); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No qualifying final placements');
    expect(fixture.nativeElement.textContent).not.toContain('History unavailable'); fixture.destroy();
  });
  it('distinguishes alternatives from next opponents and reuses identities across steps', () => {
    const snapshot = testSnapshot(); const first = snapshot.path[0];
    expect(opponentContext(snapshot, pathGroups(snapshot)[0], true)).toBe('Next opponent');
    snapshot.path = [{ ...first, pathStep: 2, pathSetId: 'later' }, first, { ...first, playerLink: 102, gamerTag: 'Other', entrantId: 22 }];
    snapshot.players.push(testPlayer(102, 'Other'));
    const groups = pathGroups(snapshot);
    expect(groups.map(group => group.step)).toEqual([1, 2]);
    expect(opponentContext(snapshot, groups[0], true)).toBe('Possible next opponent');
    expect(opponentContext(snapshot, groups[1], true)).toBe('Possible later opponent');
    expect(opponentContext(snapshot, groups[0], false)).toBe('Opponent in this capture');
    const fixture = TestBed.createComponent(SnapshotViewComponent);
    fixture.componentRef.setInput('snapshot', snapshot); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-bracket-player-card').length).toBe(4);
    expect(fixture.nativeElement.textContent).toContain('Alternative opponents'); fixture.destroy();
  });
  it('keeps every round-robin match and does not promote unordered entries to next', () => {
    const snapshot = testSnapshot({ bracketType: 'ROUND_ROBIN' });
    snapshot.path.push({ ...snapshot.path[0], pathStep: 2, pathSetId: 'second' }, { ...snapshot.path[0], pathStep: null, pathSetId: 'unknown' });
    const groups = pathGroups(snapshot);
    expect(groups.length).toBe(3); expect(opponentContext(snapshot, groups[1], true)).toBe('Scheduled opponent');
    expect(opponentContext(snapshot, groups[2], true)).not.toContain('Next');
  });
});
