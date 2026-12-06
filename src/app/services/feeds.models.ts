// Provider /api/event-feeds contracts. GUID feed/subscription IDs are distinct
// from numeric calendar, edition, bracket, and Start.gg IDs.
export type FeedProvider = 'Discord';
export type FeedAttendance = 'InPerson' | 'Online' | 'Both';
export type FeedSchedule =
  | { mode: 'OnInsert'; intervalHours?: null; utcTime?: null }
  | { mode: 'Interval'; intervalHours: number; utcTime?: null }
  | { mode: 'Daily'; intervalHours?: null; utcTime: string };

export interface EventFeedFilter {
  gameIds: number[];
  regionIds: string[];
  states?: string[];
  city?: string | null;
  attendance: FeedAttendance;
  lookAheadDays: number;
  minimumEntrants: number;
  registrationOpenOnly: boolean;
  maxEvents: number;
}
export interface EventFeedOptions {
  games: { id: number; name: string }[];
  regions: { id: string; name: string; states: string[] }[];
  schedules: { id: string; name: string; defaultIntervalHours: number | null; requiresUtcTime: boolean }[];
  supportedProviders: FeedProvider[];
  discordConnectionAvailable: boolean;
  discordWebhookConnectionAvailable: boolean;
  /** Provider configuration only; not a worker health check. */
  deliveryEnabled: boolean;
}
export interface CreateEventFeedRequest {
  name: string;
  providers: FeedProvider[];
  filter: EventFeedFilter;
  schedule: FeedSchedule;
  enabled: boolean;
  /** Whole hours 0–168. Omitted/null defaults to 5 on create, preserves the saved value on update. */
  cooldownHours?: number | null;
}
export interface UpdateEventFeedRequest extends CreateEventFeedRequest {
  expectedVersion: number;
}
// Responses include effective cooldownHours. The inherited optional field permits older deployments
// to remain unknown instead of silently substituting the create default.
export interface EventFeedDefinition extends CreateEventFeedRequest {
  id: string;
  createdByUserId: number;
  version: number;
}
export interface EventFeedSubscription {
  id: string;
  feedId: string;
  name: string;
  provider: FeedProvider;
  filter: EventFeedFilter;
  schedule: FeedSchedule;
  enabled: boolean;
  /** Effective feed policy; absent/null on an older response means unknown, not five hours. */
  cooldownHours?: number | null;
  /** Schedule state, not a guaranteed send time. */
  nextRunAtUtc: string | null;
  version: number;
  /** Currently AwaitingDiscord or Connected; tolerate future server values. */
  connectionStatus: string;
  discordGuildId: string | null;
  discordChannelId: string | null;
}
export type ConnectDiscordWebhookRequest = {
  webhookUrl: string;
  /** Subscription version, independent of the definition version. */
  expectedVersion?: number;
} & ({ feedId: string; feedName?: never } | { feedName: string; feedId?: never });
export interface FeedDelivery {
  id: string;
  feedId: string;
  subscriptionId: string;
  /** Pending, Sending, Sent, Skipped, Failed, Unknown, Cancelled, or a future value. */
  status: string;
  attempts: number;
  scheduledFor: string;
  completedAt: string | null;
  messageId: string | null;
  outcome: string | null;
}
export interface FeedBracket {
  editionId: number;
  tournamentId: number;
  gameId: number;
  gameName: string;
  urlSlug: string;
  startTimeUtc: string | null;
  entrants: number | null;
}
export interface UpcomingFeedEvent {
  editionId: number;
  tournamentId: number;
  gameId: number;
  name: string;
  urlSlug: string;
  startTimeUtc: string;
  endTimeUtc: string | null;
  city: string | null;
  state: string | null;
  isOnline: boolean;
  entrants: number | null;
  lastUpdatedUtc: string | null;
  brackets: FeedBracket[];
  broadcasts: { provider: string; url: string }[];
}
export interface EventFeedPreview {
  events: UpcomingFeedEvent[];
  hasMore: boolean;
  generatedAtUtc: string;
}
export interface CreateMajorCalendarEdition {
  name: string;
  circuit?: string | null;
  startggId?: number | null;
  gameIds: number[];
  /** Calendar inputs include an explicit UTC offset. */
  startsAt: string;
  endsAt?: string | null;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  online: boolean;
  active: boolean;
}
export interface UpdateMajorCalendarEdition extends CreateMajorCalendarEdition {
  version: number;
}
export interface MajorCalendarEdition extends UpdateMajorCalendarEdition {
  id: number;
}
