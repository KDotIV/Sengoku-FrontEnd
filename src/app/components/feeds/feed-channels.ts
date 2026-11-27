// UI scaffolding only. Planned channels are not part of the Discord-only API DTO.
export type FeedChannel = 'discord' | 'twitter' | 'instagram' | 'email';
export const FEED_CHANNELS: readonly { id: FeedChannel; name: string; description: string; planned: boolean }[] = [
  { id: 'discord', name: 'Discord', description: 'Channel webhook', planned: false },
  { id: 'twitter', name: 'Twitter / X', description: 'Posts to your account', planned: true },
  { id: 'instagram', name: 'Instagram', description: 'Updates to your account', planned: true },
  { id: 'email', name: 'Email + Excel', description: 'Message with an .xlsx attachment', planned: true }
];
