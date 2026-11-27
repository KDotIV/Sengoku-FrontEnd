import { HttpErrorResponse } from '@angular/common/http';

export type ApiErrorContext = 'general' | 'sign-in' | 'bracket-import' | 'feed' | 'feed-admin' | 'discord-connect' | 'league-registration';

function publicMessage(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim() || value.length >= 300 ||
      /[\r\n<>]|https?:\/\/|stack\s*trace|\bat\s+\S+\(/i.test(value)) return undefined;
  return value.replace(/^FAILED:\s*/, '').trim();
}

export function apiErrorMessage(error: unknown, fallback: string, context: ApiErrorContext = 'general'): string {
  if (error instanceof HttpErrorResponse) {
    if (context === 'league-registration') {
      if (error.status === 0 || error.status >= 500) return 'Registration could not be confirmed. Check membership before trying again.';
      if (error.status === 403) return 'Verify your Start.gg account and refresh your account before joining this league.';
      if (error.status === 404) return 'This league or the registration service is unavailable. Reload the league before trying again.';
    }
    const feed = context === 'feed' || context === 'feed-admin' || context === 'discord-connect';
    if (error.status === 0) return feed
      ? 'Unable to confirm the request. Reload the feed or subscription to check its state before trying again.'
      : 'Unable to reach Sengoku. Check your connection and try again.';
    if (error.status === 401) return context === 'sign-in'
      ? 'Check your email and password and try signing in again.' : 'Your session has expired. Please sign in again.';
    if (error.status === 403) {
      if (context === 'bracket-import') return 'Link your Start.gg account and use your own player profile to import brackets.';
      if (context === 'feed-admin') return 'Administrator access is required. Refresh your account before trying again.';
      if (feed) return 'You do not have access to this feed or subscription. Refresh your account and select a subscription you own.';
      return 'You do not have permission to perform this action.';
    }
    if (error.status === 404 && feed) return 'This feed or subscription is unavailable. Reload the list to see what is available.';
    if (error.status === 429) return 'Too many requests. Wait a moment before trying again.';
    if (error.status === 503) return context === 'discord-connect'
      ? 'Discord connection is unavailable. Refresh connection options before trying again.'
      : 'The service is temporarily unavailable. Check again later; review any pending changes before retrying.';
    // Server errors currently include stack traces. Do not expose them in the UI.
    if (error.status >= 500) return fallback;
    if (error.status === 409) return feed
      ? 'This feed, subscription, or calendar edition changed. Keep your draft, reload the current version, and review it before retrying.'
      : publicMessage(error.error?.response ?? error.error) ?? 'This item changed. Reload it before trying again.';
    if (error.status === 400) {
      const message = publicMessage(error.error?.response ?? error.error);
      if (message) return message;
      // ValidationProblemDetails uses errors; do not surface arbitrary ProblemDetails.detail.
      const errors = error.error?.errors;
      if (errors && typeof errors === 'object') {
        for (const values of Object.values(errors)) {
          if (Array.isArray(values)) {
            const validation = values.map(publicMessage).find(Boolean);
            if (validation) return validation;
          }
        }
      }
      return 'The request was rejected. Check your entries and refresh your session before trying again.';
    }
    return fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
