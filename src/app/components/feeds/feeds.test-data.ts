import { EventFeedDefinition, EventFeedOptions, EventFeedPreview, EventFeedSubscription } from '../../services/feeds.models';

export const feedOptions: EventFeedOptions = {
  games: [{ id: 33945, name: 'Guilty Gear Strive' }, { id: 48548, name: 'Granblue Fantasy Versus Rising' }],
  regions: [{ id: 'southeast', name: 'Southeast', states: ['GA'] }], schedules: [], supportedProviders: ['Discord'],
  discordConnectionAvailable: false, discordWebhookConnectionAvailable: true, deliveryEnabled: true
};
export const testFeed: EventFeedDefinition = {
  id: '11111111-1111-4111-8111-111111111111', name: 'Southeast anime events', version: 3, createdByUserId: 1,
  enabled: true, cooldownHours: 5, providers: ['Discord'], schedule: { mode: 'OnInsert' },
  filter: { gameIds: [33945, 48548], regionIds: ['southeast'], attendance: 'InPerson', lookAheadDays: 14,
    minimumEntrants: 0, registrationOpenOnly: true, maxEvents: 5 }
};
export const testSubscription: EventFeedSubscription = {
  id: '22222222-2222-4222-8222-222222222222', feedId: testFeed.id, name: testFeed.name,
  filter: testFeed.filter, schedule: testFeed.schedule, enabled: false, cooldownHours: 5, nextRunAtUtc: null, version: 1,
  provider: 'Discord', connectionStatus: 'AwaitingDiscord', discordGuildId: null, discordChannelId: null
};
export const testPreview: EventFeedPreview = {
  generatedAtUtc: '2026-11-27T18:00:00Z', hasMore: true,
  events: [{ editionId: 1, tournamentId: 2, gameId: 33945, name: 'Local Anime Tournament', urlSlug: '',
    startTimeUtc: '2026-12-01T10:00:00Z', endTimeUtc: '2026-12-02T10:00:00Z', city: 'Atlanta', state: 'GA',
    isOnline: false, entrants: null, lastUpdatedUtc: null, broadcasts: [], brackets: [
      { editionId: 1, tournamentId: 2, gameId: 33945, gameName: 'Guilty Gear Strive', urlSlug: 'tournament/local/event/strive', startTimeUtc: '2026-12-01T11:00:00Z', entrants: 12 },
      { editionId: 1, tournamentId: 3, gameId: 33945, gameName: 'Guilty Gear Strive', urlSlug: '', startTimeUtc: null, entrants: null },
      { editionId: 1, tournamentId: 4, gameId: 48548, gameName: 'Granblue Fantasy Versus Rising', urlSlug: '', startTimeUtc: null, entrants: null }
    ] }]
};
