import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from './api-error';

describe('Contextual API errors', () => {
  const failure = (status: number, error: unknown = null) => new HttpErrorResponse({ status, error });
  it('limits Start.gg advice to bracket imports', () => {
    const forbidden = failure(403);
    expect(apiErrorMessage(forbidden, '', 'bracket-import')).toContain('Start.gg');
    expect(apiErrorMessage(forbidden, '', 'feed-admin')).toContain('Administrator');
    expect(apiErrorMessage(forbidden, '', 'feed')).toContain('subscription you own');
    expect(apiErrorMessage(forbidden, '')).not.toContain('Start.gg');
  });
  it('distinguishes bad sign-in credentials from an expired session', () => {
    expect(apiErrorMessage(failure(401), '', 'sign-in')).toContain('email and password');
    expect(apiErrorMessage(failure(401), '', 'feed')).toContain('session has expired');
  });
  it('gives explicit recovery for conflicts, CSRF rejection, throttling and unavailable connections', () => {
    expect(apiErrorMessage(failure(409), '', 'feed-admin')).toContain('Keep your draft');
    expect(apiErrorMessage(failure(400), '', 'feed')).toContain('refresh your session');
    expect(apiErrorMessage(failure(429), '', 'feed')).toContain('Wait');
    expect(apiErrorMessage(failure(503), '', 'discord-connect')).toContain('Refresh connection options');
    expect(apiErrorMessage(failure(0), '', 'discord-connect')).toContain('check its state');
  });
  it('uses bounded validation messages without exposing server diagnostics or webhook URLs', () => {
    expect(apiErrorMessage(failure(400, { response: 'Select at least one region.' }), '')).toBe('Select at least one region.');
    expect(apiErrorMessage(failure(400, { errors: { GameIds: ['Select a game.'] } }), '')).toBe('Select a game.');
    for (const response of ['<html>failure</html>', 'Stack trace: private data', 'https://discord.com/api/webhooks/secret', 'x'.repeat(301)]) {
      expect(apiErrorMessage(failure(400, { response }), '')).not.toContain(response);
    }
    expect(apiErrorMessage(failure(500, { detail: 'private stack' }), 'Unable to save.')).toBe('Unable to save.');
  });
});
