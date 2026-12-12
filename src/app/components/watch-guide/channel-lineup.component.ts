import { Component, ElementRef, inject, input, output } from '@angular/core';
import type { ChannelListing } from './channel-listing';

@Component({
  selector: 'app-channel-lineup',
  templateUrl: './channel-lineup.component.html',
  styleUrl: './channel-lineup.component.css'
})
export class ChannelLineupComponent {
  readonly channels = input.required<ChannelListing[]>();
  readonly selectedId = input<number>();
  readonly choose = output<number>();
  readonly schedule = output<number>();
  readonly highlights = ['All', 'Live', 'Replay'] as const;
  highlight: typeof this.highlights[number] = 'All';
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  navigate(event: KeyboardEvent): void {
    const current = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-row]');
    if (!current) return;
    const index = Number(current.dataset['row']);
    const onSchedule = current.classList.contains('next');
    const offset = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!offset && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const row = this.element.nativeElement.querySelectorAll<HTMLButtonElement>(
      'button[data-row="' + (index + offset) + '"]');
    event.preventDefault();
    const next = (offset ? onSchedule : event.key === 'ArrowRight') ? row[1] : row[0];
    (next && !next.disabled ? next : row[0])?.focus();
  }
}
