import { AfterViewInit, Component, computed, DestroyRef, ElementRef, inject, Input, signal, ViewChild } from '@angular/core';

@Component({
  selector: 'app-watch-viewing-layout',
  templateUrl: './watch-viewing-layout.component.html',
  styleUrl: './watch-viewing-layout.component.css'
})
export class WatchViewingLayoutComponent implements AfterViewInit {
  @ViewChild('deck') private deck!: ElementRef<HTMLElement>;
  @Input() minStream = 200;
  private readonly minGuide = 220;
  private readonly dividerHeight = 44;
  private readonly available = signal(856);
  readonly streamHeight = signal(565);
  readonly maxStream = computed(() => this.available() - this.minGuide);
  readonly guideHeight = computed(() => this.available() - this.streamHeight());
  readonly streamPercent = computed(() => Math.round(this.streamHeight() / this.available() * 100));
  readonly valueText = computed(() => `${this.streamPercent()}% stream, ${100 - this.streamPercent()}% guide`);
  readonly resizing = signal(false);
  private preferredShare = .66;
  private drag: { id: number; y: number; height: number } | null = null;
  private observer?: ResizeObserver;

  constructor() { inject(DestroyRef).onDestroy(() => this.observer?.disconnect()); }

  ngAfterViewInit(): void {
    this.observer = new ResizeObserver(() => {
      const available = this.deck.nativeElement.clientHeight - this.dividerHeight;
      if (available < this.minStream + this.minGuide) return;
      this.available.set(available);
      this.setSize(available * this.preferredShare, false);
    });
    this.observer.observe(this.deck.nativeElement);
  }
  setSize(value: number, remember = true): void {
    if (!Number.isFinite(value)) return;
    const next = Math.round(Math.min(this.maxStream(), Math.max(this.minStream, value)));
    this.streamHeight.set(next);
    if (remember) this.preferredShare = next / this.available();
  }
  resizeFromInput(event: Event): void { this.setSize((event.target as HTMLInputElement).valueAsNumber); }
  reset(): void { this.preferredShare = .66; this.setSize(this.available() * this.preferredShare, false); }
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
      Home: this.minStream, End: this.maxStream()
    };
    if (!Object.prototype.hasOwnProperty.call(sizes, event.key)) return;
    event.preventDefault(); this.setSize(sizes[event.key]);
  }
}
