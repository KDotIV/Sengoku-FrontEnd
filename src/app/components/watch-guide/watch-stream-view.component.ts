import { DOCUMENT } from '@angular/common';
import { afterNextRender, Component, computed, effect, ElementRef, HostListener, inject, Injector, input, output, signal, ViewChild } from '@angular/core';
import type { StandbyMessage } from './channel-listing';
import { WatchTestPatternComponent } from './watch-test-pattern.component';

@Component({
  selector: 'app-watch-stream-view',
  imports: [WatchTestPatternComponent],
  templateUrl: './watch-stream-view.component.html',
  styleUrls: ['./watch-stream-view.component.css', './watch-stream-layout.css']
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
  private readonly nativeFullscreen = signal(false);
  readonly expanded = signal(false);
  readonly fullscreen = computed(() => this.nativeFullscreen() || this.expanded());
  readonly fullscreenPending = signal(false);
  readonly fullscreenMessage = signal('');
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  @ViewChild('streamView', { static: true }) private streamView!: ElementRef<HTMLElement>;
  readonly fullscreenLabel = computed(() => {
    if (this.expanded()) return 'Exit expanded view';
    if (this.nativeFullscreen()) return 'Exit fullscreen';
    return !this.preview() && !this.canFullscreen() ? 'Expand' : 'Fullscreen';
  });

  constructor() {
    // Keep the same provider frame mounted. Limit focus to the expanded view
    // and leave the separate Schedule dialog available above it.
    effect(onCleanup => {
      if (!this.expanded()) return;
      const background: HTMLElement[] = [];
      const view = this.streamView.nativeElement;
      for (let node = view; node.parentElement && node.parentElement !== this.document.body; node = node.parentElement) {
        for (const sibling of Array.from(node.parentElement.children)) {
          if (sibling instanceof HTMLElement && sibling !== node && !sibling.inert && sibling.tagName !== 'DIALOG') {
            sibling.inert = true;
            background.push(sibling);
          }
        }
      }
      onCleanup(() => background.forEach(node => node.inert = false));
    });
  }

  private canFullscreen(): boolean {
    return this.document.fullscreenEnabled && typeof this.streamView.nativeElement.requestFullscreen === 'function';
  }

  @HostListener('document:keydown.escape')
  exitExpanded(): void {
    if (this.expanded() && !this.document.querySelector('dialog[open]')) {
      this.expanded.set(false);
      // Rotation may have moved the inline view while the player filled the window.
      afterNextRender(() => {
        const view = this.streamView.nativeElement;
        if (view.isConnected && !this.expanded()) {
          (view.querySelector('[player]') ?? view).scrollIntoView({ block: 'center', inline: 'nearest' });
        }
      }, { injector: this.injector });
    }
  }

  @HostListener('document:fullscreenchange')
  syncFullscreen(): void {
    this.nativeFullscreen.set(this.document.fullscreenElement === this.streamView.nativeElement);
    this.fullscreenMessage.set('');
  }

  async toggleFullscreen(): Promise<void> {
    if (this.fullscreenPending()) return;
    if (this.expanded()) {
      this.exitExpanded();
      return;
    }
    const element = this.streamView.nativeElement;
    const exiting = this.document.fullscreenElement === element;
    this.fullscreenMessage.set('');
    if (exiting ? typeof this.document.exitFullscreen !== 'function' : !this.canFullscreen()) {
      if (!exiting && !this.preview()) this.expanded.set(true);
      else this.fullscreenMessage.set(exiting ? 'Press Esc to exit fullscreen.' : 'Fullscreen is unavailable in this browser.');
      return;
    }
    this.fullscreenPending.set(true);
    try {
      if (exiting) await this.document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      if (!exiting && !this.preview()) this.expanded.set(true);
      else this.fullscreenMessage.set(exiting ? 'Could not exit fullscreen. Press Esc to leave.' :
        'Fullscreen could not start. Please try again.');
    } finally {
      // Read native state rather than assuming the requested transition succeeded.
      this.nativeFullscreen.set(this.document.fullscreenElement === element);
      this.fullscreenPending.set(false);
    }
  }
}
