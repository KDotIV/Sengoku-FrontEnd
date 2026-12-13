import { Component, computed, effect, ElementRef, input, output, signal, viewChild, viewChildren } from '@angular/core';
import type { ChannelListing } from './channel-listing';
import { firstWindow, guideTime, timelineBlocks, timelineWindow } from './channel-timeline';

@Component({
  selector: 'app-channel-lineup',
  templateUrl: './channel-lineup.component.html',
  styleUrls: ['./channel-lineup.component.css', './channel-timeline.css', './channel-hours.css']
})
export class ChannelLineupComponent {
  readonly channels = input.required<ChannelListing[]>();
  readonly selectedId = input<number>();
  readonly choose = output<number>();
  readonly schedule = output<{ id: number; key?: string }>();
  readonly visibleGames = output<number[]>();
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('channelButton');
  readonly highlights = ['All', 'Live', 'Replay'] as const;
  highlight: typeof this.highlights[number] = 'All';
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly requested = signal<number | null>(null);
  private readonly minute = signal(0);
  readonly window = computed(() => {
    this.minute();
    const now = guideTime(this.channels(), performance.now());
    return now === null ? null : timelineWindow(now, this.requested());
  });
  readonly rows = computed(() => {
    const range = this.window();
    return this.channels().map(item => {
      const blocks = range ? timelineBlocks(item, range.start, range.end) : [];
      const week = item.weekly?.week;
      const day = week && Date.parse(week.days[0].startsAt) === range?.days[0].at
        ? week.days.find(d => Date.parse(d.startsAt) === range.day.at) : undefined;
      const empty = item.weekly && !day ? item.weekly.status === 'loading' ? 'Loading schedule…' :
        item.weekly.status === 'missing' ? 'No weekly schedule' : 'Schedule unavailable' :
        day ? 'No programs in this window' : item.available ? 'No published slots' : item.title;
      return { item, blocks: item.weekly && !day ? [] : blocks, empty, day,
        coverage: day ? (day.coverage === 'full' ? 'Full replay coverage' : day.coverage === 'partial'
          ? 'Partial replay coverage' : day.gaps.length ? 'No replays' : 'Reserved day') : null };
    });
  });
  readonly days = computed(() => {
    const range = this.window();
    return range?.days.map((day, index) => {
      const published = this.channels().map(item => item.weekly?.week?.days[index])
        .find(record => record && Date.parse(record.startsAt) === day.at);
      return {
        ...day, jump: index ? firstWindow(this.channels(), day) : null, status: published?.status,
        weekly: this.channels().some(item => item.weekly),
        count: this.channels().filter(item => item.plan.some(slot => slot.start < day.until && slot.end > day.at)).length
      };
    }) ?? [];
  });

  constructor() {
    effect(onCleanup => {
      const buttons = this.buttons();
      if (typeof IntersectionObserver === 'undefined') {
        this.visibleGames.emit(buttons.map(b => Number(b.nativeElement.dataset['game'])));
        return;
      }
      const visible = new Set<number>();
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const id = Number((entry.target as HTMLElement).dataset['game']);
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        this.visibleGames.emit([...visible]);
      });
      buttons.forEach(b => observer.observe(b.nativeElement));
      onCleanup(() => observer.disconnect());
    });
    effect(onCleanup => {
      this.minute();
      const now = guideTime(this.channels(), performance.now());
      if (now === null) return;
      const timer = window.setTimeout(() => this.minute.update(n => n + 1), 60_000 - now % 60_000);
      onCleanup(() => clearTimeout(timer));
    });
  }

  move(start: number | null): void {
    this.requested.set(start);
    this.scroller().nativeElement.scrollLeft = 0;
  }

  navigate(event: KeyboardEvent): void {
    const current = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-row]');
    if (!current) return;
    const index = Number(current.dataset['row']);
    const offset = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!offset && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const buttons = (row: number) => Array.from(this.scroller().nativeElement.querySelectorAll<HTMLButtonElement>(
      'button[data-row="' + row + '"]:enabled'));
    const target = buttons(index + offset);
    const column = buttons(index).indexOf(current) + (offset ? 0 : event.key === 'ArrowLeft' ? -1 : 1);
    event.preventDefault();
    target[Math.min(column, target.length - 1)]?.focus();
  }
}
