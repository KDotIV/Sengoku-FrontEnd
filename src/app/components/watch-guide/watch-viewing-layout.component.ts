import { Component, computed, input, signal } from '@angular/core';

@Component({
  selector: 'app-watch-viewing-layout',
  host: { '(window:resize)': 'onViewportResize()' },
  templateUrl: './watch-viewing-layout.component.html',
  styleUrl: './watch-viewing-layout.component.css'
})
export class WatchViewingLayoutComponent {
  readonly minStream = input(200);
  private readonly preferredShare = signal(.66);
  private readonly available = signal(this.viewportSpace());
  // A short viewport can scroll down to the lineup. Keep a usable resize range.
  readonly maxStream = computed(() => Math.max(this.minStream() + 60, this.available() - 220));
  readonly streamHeight = computed(() => this.clampHeight(this.available() * this.preferredShare()));
  readonly streamPercent = computed(() => Math.round(this.streamHeight() / this.available() * 100));
  readonly valueText = computed(() => `Stream height ${this.streamHeight()} pixels`);
  readonly resizing = signal(false);
  private drag: { id: number; y: number; height: number } | null = null;

  // The lineup grows with its rows, so its height must never feed back into player sizing.
  private viewportSpace(): number {
    const height = window.matchMedia('(max-width: 600px)').matches
      ? Math.min(850, Math.max(650, window.innerHeight - 110))
      : Math.min(1100, Math.max(760, window.innerHeight - 30));
    return height - 44; // Divider
  }
  onViewportResize(): void { this.available.set(this.viewportSpace()); }
  private clampHeight(value: number): number {
    return Math.round(Math.min(this.maxStream(), Math.max(this.minStream(), value)));
  }
  private setSize(value: number): void {
    if (Number.isFinite(value)) this.preferredShare.set(this.clampHeight(value) / this.available());
  }
  resizeFromInput(event: Event): void { this.setSize((event.target as HTMLInputElement).valueAsNumber); }
  reset(): void { this.preferredShare.set(.66); }
  beginResize(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) return;
    const handle = event.currentTarget as HTMLElement;
    this.drag = { id: event.pointerId, y: event.clientY, height: this.streamHeight() };
    handle.focus({ preventScroll: true }); handle.setPointerCapture(event.pointerId);
    this.resizing.set(true); event.preventDefault();
  }
  resize(event: PointerEvent): void {
    if (this.drag?.id === event.pointerId) this.setSize(this.drag.height + event.clientY - this.drag.y);
  }
  endResize(event: PointerEvent): void {
    if (this.drag?.id !== event.pointerId) return;
    this.drag = null; this.resizing.set(false);
    const handle = event.currentTarget as HTMLElement;
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
  }
  resizeWithKeys(event: KeyboardEvent): void {
    const step = event.shiftKey ? 50 : 20;
    const sizes: Record<string, number> = {
      ArrowUp: this.streamHeight() - step, ArrowDown: this.streamHeight() + step,
      Home: this.minStream(), End: this.maxStream()
    };
    if (!Object.prototype.hasOwnProperty.call(sizes, event.key)) return;
    event.preventDefault(); this.setSize(sizes[event.key]);
  }
}
