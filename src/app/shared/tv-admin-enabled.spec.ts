import { environment } from '../../environments/environment-api';
import { tvAdminEnabled, tvAdministrator } from './tv-admin-enabled';

describe('TV_FGC Admin availability', () => {
  const original = { ...environment };
  afterEach(() => { Object.assign(environment, original); });

  it('allows only exact loopback hostnames in development', () => {
    for (const origin of ['https://localhost:4200', 'http://127.0.0.1:4281', 'http://[::1]']) {
      expect(tvAdminEnabled(origin)).toBeTrue();
    }
    for (const origin of ['https://battleledger.io', 'https://localhost.example', 'http://127.0.0.1.example',
      'http://192.168.1.1', 'https://localhost@other.test', 'file://localhost', '']) {
      expect(tvAdminEnabled(origin)).toBeFalse();
    }
  });

  it('stays unavailable if disabled or when a production build is served locally', () => {
    environment.tvAdminEnabled = false;
    expect(tvAdminEnabled('http://localhost')).toBeFalse();
    environment.tvAdminEnabled = true;
    environment.production = true;
    expect(tvAdminEnabled('http://127.0.0.1')).toBeFalse();
  });
  it('rejects direct hosted Provider configuration in development', () => {
    environment.apiUrl = 'https://example.test/api';
    expect(tvAdminEnabled('http://localhost')).toBeFalse();
  });

  it('requires the exact HTTPS site and Provider pair for the hosted build', () => {
    const site = 'https://battleledger.io';
    const apiUrl = 'https://sengoku-alexandria-qa.azurewebsites.net/api';
    Object.assign(environment, { production: true, apiUrl });
    expect(tvAdminEnabled(site)).toBeTrue();
    for (const other of ['https://localhost:4200', 'https://www.battleledger.io', 'https://battleledger.io.example',
      'http://battleledger.io', site + ':444', 'https://test.azurestaticapps.net', 'null']) {
      expect(tvAdminEnabled(other)).toBeFalse();
    }
    for (const api of ['/api', apiUrl + '/extra', 'https://unapproved.test/api']) {
      environment.apiUrl = api;
      expect(tvAdminEnabled(site)).toBeFalse();
    }
    Object.assign(environment, { apiUrl, tvAdminEnabled: false });
    expect(tvAdminEnabled(site)).toBeFalse();
  });

  it('requires a positive account ID and a literal admin role', () => {
    const actor = { userId: 3, playerId: 0, userName: 'Operator', isAdmin: true };
    expect(tvAdministrator(actor)).toBeTrue();
    expect(tvAdministrator(null)).toBeFalse();
    for (const userId of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(tvAdministrator({ ...actor, userId })).toBeFalse();
    }
    expect(tvAdministrator({ ...actor, isAdmin: false })).toBeFalse();
    expect(tvAdministrator({ ...actor, isAdmin: 'true' as unknown as boolean })).toBeFalse();
  });
});
