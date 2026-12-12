import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, HostListener, inject, input, output, signal, ViewChild } from '@angular/core';
import type { StandbyMessage } from './channel-listing';
import { WatchTestPatternComponent } from './watch-test-pattern.component';

@Component({
  selector: 'app-watch-stream-view',
  imports: [WatchTestPatternComponent],
  templateUrl: './watch-stream-view.component.html',
  styleUrl: './watch-stream-view.component.css'
})
export class WatchStreamViewComponent {
  readonly number = input.required<string>();
  readonly channel = input.required<string>();
  readonly title = input.required<string>();
  readonly standby = input<StandbyMessage | null>(null);
  readonly artwork = input<string | undefined>();
  readonly preview = input(false);
  readonly failedArt = signal('');
  readonly details = output<void>();
  readonly fullscreen = signal(false);
  readonly fullscreenPending = signal(false);
  readonly fullscreenMessage = signal('');
  private readonly document = inject(DOCUMENT);
  @ViewChild('streamView', { static: true }) private streamView!: ElementRef<HTMLElement>;

  @HostListener('document:fullscreenchange')
  syncFullscreen(): void {
    this.fullscreen.set(this.document.fullscreenElement === this.streamView.nativeElement);
    this.fullscreenMessage.set('');
  }

  async toggleFullscreen(): Promise<void> {
    if (this.fullscreenPending()) return;
    const element = this.streamView.nativeElement;
    const exiting = this.document.fullscreenElement === element;
    this.fullscreenMessage.set('');
    if (exiting ? typeof this.document.exitFullscreen !== 'function' :
        typeof element.requestFullscreen !== 'function' || !this.document.fullscreenEnabled) {
      this.fullscreenMessage.set(exiting ? 'Press Esc to exit fullscreen.' : 'Fullscreen is unavailable in this browser.');
      return;
    }
    this.fullscreenPending.set(true);
    try {
      if (exiting) await this.document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      this.fullscreenMessage.set(exiting ? 'Could not exit fullscreen. Press Esc to leave.' :
        'Fullscreen could not start. Please try again.');
    } finally {
      // Read native state rather than assuming the requested transition succeeded.
      this.fullscreen.set(this.document.fullscreenElement === element);
      this.fullscreenPending.set(false);
    }
  }
}
