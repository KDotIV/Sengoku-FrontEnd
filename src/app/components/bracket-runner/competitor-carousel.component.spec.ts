import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CompetitorCarouselComponent } from './competitor-carousel.component';
import { testCarouselSnapshot, testCompletedSnapshot } from '../../services/bracket-snapshot.test-data';

describe('Competitor Path carousel', () => {
  let fixture: ComponentFixture<CompetitorCarouselComponent>;
  function start(snapshot = testCarouselSnapshot(), mobile = false) {
    fixture = TestBed.createComponent(CompetitorCarouselComponent);
    fixture.componentRef.setInput('snapshot', snapshot);
    fixture.componentRef.setInput('mobile', mobile);
    fixture.detectChanges();
    return fixture.componentInstance;
  }
  afterEach(() => fixture?.destroy());

  it('browses three candidates without moving the next-opponent badge or inventing matchup data', () => {
    const component = start();
    expect(component.visible().map(slide => slide.playerId)).toEqual([101, 102, 103]);
    component.move(1); fixture.detectChanges();
    expect(component.visible().map(slide => slide.playerId)).toEqual([102, 103, 104]);
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Competitor Path');
    expect(text).toContain('Current round not published');
    expect(text).toContain('Players to beat are not yet confirmed');
    expect(text).not.toMatch(/Next opponent|Winner of Set|Step \d|Option \d/);
    expect(component.visible().slice(0, 2).every(slide => slide.alternatives)).toBeTrue();
  });

  it('preserves position on identical reads, resets for new captures, and clamps when resizing', () => {
    const snapshot = testCarouselSnapshot();
    const component = start(snapshot, true);
    for (let i = 0; i < 6; i++) component.move(1);
    fixture.detectChanges();
    expect(component.start()).toBe(6);
    fixture.componentRef.setInput('snapshot', { ...snapshot }); fixture.detectChanges();
    expect(component.start()).toBe(6);
    fixture.componentRef.setInput('mobile', false); fixture.detectChanges();
    expect(component.start()).toBe(4); expect(component.visible().length).toBe(3);
    component.move(1); expect(component.start()).toBe(4);
    fixture.componentRef.setInput('snapshot', { ...snapshot, snapshotId: 'new-capture' }); fixture.detectChanges();
    expect(component.start()).toBe(0);
  });

  it('preserves all eight completed sets and repeated opponents in server order', () => {
    const component = start(testCompletedSnapshot(), true);
    const sets: string[] = [], players: number[] = [];
    for (let i = 0; i < 8; i++) {
      sets.push(component.visible()[0].playedSet!.setId);
      players.push(component.visible()[0].playerId);
      component.move(1); fixture.detectChanges();
    }
    expect(sets).toEqual(Array.from({ length: 8 }, (_, i) => String(1000 + i)));
    expect(players.filter(id => id === 103).length).toBe(3);
    expect(component.start()).toBe(7);
    expect(fixture.nativeElement.textContent).toContain('Grand Final Reset');
    expect(fixture.nativeElement.textContent).not.toMatch(/Next opponent|Players to beat|Current round not published/);
  });

  it('keeps history available during an active run and falls back when a dossier is absent', () => {
    const completed = testCompletedSnapshot();
    const snapshot = { ...testCarouselSnapshot(), playedSetsStatus: completed.playedSetsStatus, playedSets: completed.playedSets };
    const component = start(snapshot);
    component.view.set('played'); fixture.detectChanges();
    expect(component.visible()[0].playedSet?.setId).toBe('1000');
    component.move(1); component.view.set('upcoming'); fixture.detectChanges();
    expect(component.start()).toBe(0);
    for (let i = 0; i < 4; i++) component.move(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Missing dossier');
    expect(fixture.nativeElement.querySelector('.missing')?.textContent).toContain('Player history unavailable');
  });
});
