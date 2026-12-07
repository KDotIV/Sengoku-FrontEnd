import { Component, input, output } from '@angular/core';
import { GuideChannel, GuideProgram } from './watch-guide.preview';

@Component({
  selector: 'app-watch-guide-channel',
  templateUrl: './watch-guide-channel.component.html',
  styleUrl: './watch-guide-channel.component.css'
})
export class WatchGuideChannelComponent {
  readonly channel = input.required<GuideChannel>();
  readonly selectedId = input('');
  readonly highlight = input<GuideProgram['kind'] | 'All'>('All');
  readonly choose = output<GuideProgram>();
}
