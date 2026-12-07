import { TestBed } from '@angular/core/testing';
import { FeedGameBannerComponent } from './feed-game-banner.component';

describe('Feed game banners', () => {
  function banner(ids: readonly number[]) {
    const fixture = TestBed.createComponent(FeedGameBannerComponent);
    fixture.componentRef.setInput('gameIds', ids);
    fixture.detectChanges();
    return fixture;
  }

  it('uses up to three distinct configured local games, preserving their order', () => {
    const fixture = banner([33945, 33945, 48548, 43868, 49783]);
    const dom: HTMLElement = fixture.nativeElement;
    expect(Array.from(dom.querySelectorAll('img'), image => image.getAttribute('src'))).toEqual([
      '/TournamentCards/Striveheader.jpg', '/TournamentCards/GBVSRheader.jpg', '/TournamentCards/SF6header.jpg'
    ]);
    expect(dom.getAttribute('aria-hidden')).toBe('true');
    expect(Array.from(dom.querySelectorAll('img'), image => image.alt)).toEqual(['', '', '']);
    fixture.destroy();
  });

  it('does not invent game artwork or request provider images for unknown, empty or provider-only filters', () => {
    for (const ids of [[], [999999], [17, 4985]]) {
      const fixture = banner(ids);
      expect(fixture.nativeElement.querySelector('img')).toBeNull();
      fixture.destroy();
    }
  });

  it('keeps other configured game artwork when one image fails', () => {
    const fixture = banner([33945, 48548]);
    const dom: HTMLElement = fixture.nativeElement;
    dom.querySelector('img')!.dispatchEvent(new Event('error')); fixture.detectChanges();
    expect(Array.from(dom.querySelectorAll('img'), image => image.getAttribute('src'))).toEqual(['/TournamentCards/GBVSRheader.jpg']);
    fixture.componentRef.setInput('gameIds', [49783]); fixture.detectChanges();
    expect(dom.querySelector('img')?.getAttribute('src')).toBe('/TournamentCards/T8header.png');
    fixture.destroy();
  });
});
