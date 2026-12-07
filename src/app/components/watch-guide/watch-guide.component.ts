import { Component, ElementRef, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { gameById } from '../../shared/game-catalogue';
import { WATCH_GUIDE_CHANNELS } from './watch-guide.preview';
import { GuideSelection, WatchGuideGridComponent } from './watch-guide-grid.component';
import { WatchGuideMastheadComponent } from './watch-guide-masthead.component';
import { WatchStreamViewComponent } from './watch-stream-view.component';
import { WatchViewingLayoutComponent } from './watch-viewing-layout.component';

@Component({
  selector: 'app-watch-guide', imports: [RouterLink, WatchGuideGridComponent, WatchGuideMastheadComponent, WatchStreamViewComponent, WatchViewingLayoutComponent],
  templateUrl: './watch-guide.component.html', styleUrl: './watch-guide.component.css'
})
export class WatchGuideComponent {
  @ViewChild('programDialog') private dialog!: ElementRef<HTMLDialogElement>;
  readonly channels = WATCH_GUIDE_CHANNELS;
  selection: GuideSelection = { channel: this.channels[0], program: this.channels[0].programs[0] };
  // Existing catalogue IDs are used only to reuse local presentation artwork.
  private readonly artIds: Record<string, number> = { 'tekken-8': 49783, 'street-fighter-6': 43868,
    'smash-ultimate': 1386, 'guilty-gear-strive': 33945, 'granblue-rising': 48548, 'marvel-tokon': 107706 };
  get artwork(): string | undefined { return gameById(this.artIds[this.selection.channel.id])?.image; }
  select(selection: GuideSelection): void { this.selection = selection; }
  openDetails(): void { this.dialog.nativeElement.showModal(); }
  closeDetails(): void { this.dialog.nativeElement.close(); }
  time(minutes: number): string {
    const total = 18 * 60 + minutes;
    return `${Math.floor(total / 60) % 12 || 12}:${String(total % 60).padStart(2, '0')} PM`;
  }
}
