import { Component, computed, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { gameById } from '../../shared/game-catalogue';
import { WatchGuideMastheadComponent } from './watch-guide-masthead.component';
import { WatchStreamViewComponent } from './watch-stream-view.component';
import { WatchViewingLayoutComponent } from './watch-viewing-layout.component';
import { WatchGuidePlayerComponent } from './watch-guide-player.component';
import { liveSession, WatchGuideState } from './watch-guide.state';
import { ViewerPreferences, WatchGuideWindow } from './watch-guide-window';
import { ChannelLineupComponent } from './channel-lineup.component';
import { ChannelWeekState } from './channel-week.state';
import { channelListing, liveName, providerName } from './channel-listing';
import type { LiveStream } from '../../services/watch-guide.models';

@Component({
  selector: 'app-channel-guide',
  imports: [RouterLink, WatchGuideMastheadComponent, WatchViewingLayoutComponent,
    WatchStreamViewComponent, WatchGuidePlayerComponent, ChannelLineupComponent],
  providers: [WatchGuideState, WatchGuideWindow, ChannelWeekState],
  templateUrl: './channel-guide.component.html',
  styleUrls: ['./watch-guide.component.css', './channel-guide.component.css', './watch-guide-window.css']
})
export class ChannelGuideComponent {
  private readonly schedule = viewChild.required<ElementRef<HTMLDialogElement>>('schedule');
  private readonly screen = viewChild('screen', { read: ElementRef<HTMLElement> });
  readonly viewer = inject(WatchGuideWindow);
  readonly player = viewChild(WatchGuidePlayerComponent);
  /** Undefined is the initial muted autoplay, before a viewer has chosen audio. */
  readonly mutePreference = signal(this.viewer.initial.muted);
  readonly state = inject(WatchGuideState);
  private readonly weeks = inject(ChannelWeekState);
  readonly providerName = providerName;
  readonly liveName = liveName;
  readonly channels = computed(() => {
    const selected = this.state.selected()?.channel.gameId;
    const listings = this.weeks.listings();
    return this.state.rows().map((row, index) => channelListing(row, index + this.state.channelIndex(),
      row.channel.gameId === selected ? this.state.live() : null,
      this.weeks.enabled && !this.viewer.compact
        ? listings.get(row.channel.gameId) ?? { status: 'loading', plan: [] } : undefined));
  });
  readonly selected = computed(() => {
    const row = this.state.selected();
    if (!row) return undefined;
    const index = this.state.rows().findIndex(item => item.channel.gameId === row.channel.gameId);
    return channelListing(row, index + this.state.channelIndex(), this.state.live());
  });
  readonly artwork = computed(() => {
    const channel = this.selected();
    if (!channel) return;
    const image = gameById(channel.id)?.image;
    return image?.startsWith('/TournamentCards/') ? image : undefined;
  });
  readonly visibleGames = signal<number[]>([]);
  readonly detailId = signal<number | null>(null);
  readonly detailKey = signal<string | undefined>(undefined);
  readonly detail = computed(() => this.channels().find(item => item.id === this.detailId()));

  constructor() {
    if (this.viewer.compact) effect(() => this.viewer.sync(this.preferences()));
    else {
      const visible = computed(() => {
        const details = this.detailId();
        return details === null ? this.visibleGames() : [details, ...this.visibleGames()];
      });
      effect(() => {
        const ids = visible();
        untracked(() => this.state.setVisible(ids));
      });
      if (this.weeks.enabled) effect(() => {
        const ids = this.state.rows().map(row => row.channel.gameId);
        const selected = this.state.selected();
        const preferred = this.detailId() ?? selected?.channel.gameId;
        const wanted = selected ? [selected.channel.gameId, ...visible()] : [];
        untracked(() => this.weeks.show(ids, preferred, () => this.state.refreshMissingChannels(), wanted));
      });
    }
  }

  private preferences(): ViewerPreferences {
    const stream = this.state.live();
    return { muted: this.mutePreference(), session: stream ? liveSession(stream) : undefined };
  }

  popOut(): void {
    const item = this.selected();
    if (!item) return;
    this.player()?.readMute();
    this.viewer.open(item.id, this.preferences(), prefs => this.restore(prefs, item.id));
  }

  restore(prefs: ViewerPreferences, id = this.selected()?.id): void {
    this.mutePreference.set(prefs.muted);
    if (id !== undefined) this.state.rejoin(id, prefs.session);
    requestAnimationFrame(() => this.screen()?.nativeElement.scrollIntoView({ block: 'nearest' }));
  }

  tune(id: number, stream?: LiveStream): void {
    this.viewer.message.set('');
    if (this.viewer.detached()) {
      const { muted, session } = this.viewer.close();
      this.restore({ muted: muted ?? false, session: id === this.selected()?.id ? session : undefined }, id);
      return;
    }
    // Native provider volume controls can also change the viewer's preference.
    this.player()?.readMute();
    const muted = this.mutePreference() ?? false;
    this.mutePreference.set(muted);
    if (stream) this.state.selectLive(stream);
    else if (id === this.selected()?.id) this.player()?.tune(muted);
    else this.state.select(id);
    this.screen()?.nativeElement.scrollIntoView({ block: 'nearest' });
  }

  showSchedule(id: number, key?: string): void {
    this.detailId.set(id);
    this.detailKey.set(key);
    const dialog = this.schedule().nativeElement;
    dialog.showModal();
    requestAnimationFrame(() => {
      if (!dialog.open) return;
      dialog.scrollTop = 0;
      dialog.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' });
    });
  }
}
