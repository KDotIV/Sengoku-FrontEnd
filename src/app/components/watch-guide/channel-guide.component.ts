import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { gameById } from '../../shared/game-catalogue';
import { WatchGuideMastheadComponent } from './watch-guide-masthead.component';
import { WatchStreamViewComponent } from './watch-stream-view.component';
import { WatchViewingLayoutComponent } from './watch-viewing-layout.component';
import { WatchGuidePlayerComponent } from './watch-guide-player.component';
import { WatchGuideState } from './watch-guide.state';
import { ChannelLineupComponent } from './channel-lineup.component';
import { channelListing, liveName, providerName } from './channel-listing';
import type { LiveStream } from '../../services/watch-guide.models';

@Component({
  selector: 'app-channel-guide',
  imports: [RouterLink, WatchGuideMastheadComponent, WatchViewingLayoutComponent,
    WatchStreamViewComponent, WatchGuidePlayerComponent, ChannelLineupComponent],
  providers: [WatchGuideState],
  templateUrl: './channel-guide.component.html',
  styleUrls: ['./watch-guide.component.css', './channel-guide.component.css']
})
export class ChannelGuideComponent {
  private readonly schedule = viewChild.required<ElementRef<HTMLDialogElement>>('schedule');
  private readonly screen = viewChild.required('screen', { read: ElementRef<HTMLElement> });
  readonly player = viewChild(WatchGuidePlayerComponent);
  /** Undefined is the initial muted autoplay, before a viewer has chosen audio. */
  readonly mutePreference = signal<boolean | undefined>(undefined);
  readonly state = inject(WatchGuideState);
  readonly providerName = providerName;
  readonly liveName = liveName;
  readonly channels = computed(() => {
    const selected = this.state.selected()?.channel.gameId;
    return this.state.rows().map((row, index) => channelListing(row, index,
      row.channel.gameId === selected ? this.state.live() : null));
  });
  readonly selected = computed(() => this.channels().find(item => item.id === this.state.selected()?.channel.gameId));
  readonly artwork = computed(() => {
    const channel = this.selected();
    if (!channel) return;
    const image = gameById(channel.id)?.image;
    return image?.startsWith('/TournamentCards/') ? image : undefined;
  });
  private readonly detailId = signal<number | null>(null);
  readonly detail = computed(() => this.channels().find(item => item.id === this.detailId()));

  tune(id: number, stream?: LiveStream): void {
    // Native provider volume controls can also change the viewer's preference.
    this.player()?.readMute();
    const muted = this.mutePreference() ?? false;
    this.mutePreference.set(muted);
    if (stream) this.state.selectLive(stream);
    else if (id === this.selected()?.id) this.player()?.tune(muted);
    else this.state.select(id);
    this.screen().nativeElement.scrollIntoView({ block: 'nearest' });
  }

  showSchedule(id: number): void {
    this.detailId.set(id);
    this.schedule().nativeElement.showModal();
  }
}
