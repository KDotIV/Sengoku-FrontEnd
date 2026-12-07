import { Component, ElementRef, inject, input, output } from '@angular/core';
import { GuideChannel, GuideProgram } from './watch-guide.preview';
import { WatchGuideChannelComponent } from './watch-guide-channel.component';

export interface GuideSelection { channel: GuideChannel; program: GuideProgram; }

@Component({
  selector: 'app-watch-guide-grid', imports: [WatchGuideChannelComponent],
  templateUrl: './watch-guide-grid.component.html', styleUrl: './watch-guide-grid.component.css'
})
export class WatchGuideGridComponent {
  readonly channels = input.required<readonly GuideChannel[]>();
  readonly selectedId = input('');
  readonly choose = output<GuideSelection>();
  readonly categories = ['All', 'Tournament', 'Podcast', 'Showcase'] as const;
  readonly times = ['6:00 PM', '6:30 PM', '7:00 PM', '7:30 PM'];
  category: GuideProgram['kind'] | 'All' = 'All';
  texture = true;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  // Optional remote-style navigation; ordinary Tab/Enter navigation still works.
  navigate(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-program]');
    if (!button) return;
    const channels = this.channels();
    const row = channels.findIndex(channel => channel.programs.some(program => program.id === button.dataset['program']));
    if (row < 0) return;
    const programs = channels[row].programs;
    const column = programs.findIndex(program => program.id === button.dataset['program']);
    let next: GuideProgram | undefined;
    if (event.key === 'ArrowLeft') next = programs[column - 1];
    else if (event.key === 'ArrowRight') next = programs[column + 1];
    else {
      const neighbor = channels[row + (event.key === 'ArrowUp' ? -1 : 1)];
      next = neighbor?.programs.find(program => program.start <= programs[column].start && program.start + program.duration > programs[column].start);
    }
    event.preventDefault();
    if (next) this.element.nativeElement.querySelector<HTMLButtonElement>(`[data-program="${next.id}"]`)?.focus();
  }
}
