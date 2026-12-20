import { accountReturnTo } from './account-return-to';
import { environment } from '../../environments/environment-api';
describe('Account return destinations', () => {
  it('preserves public watch URLs without allowing queries or arbitrary paths', () => {
    const path = '/bracket-runner/11111111-2222-3333-4444-555555555555';
    expect(accountReturnTo(path)).toBe(path);
    expect(accountReturnTo(path + '?next=//evil.test')).toBe('/');
    expect(accountReturnTo('/bracket-runner/../account')).toBe('/');
  });
  it('preserves league registration and the supported existing destinations', () => {
    for (const path of ['/leaderboards/71/register', '/feeds/admin', '/admin/vip-sources', '/bracket-runner', '/account']) expect(accountReturnTo(path)).toBe(path);
  });
  it('only returns to the exact enabled TV_FGC Admin route', () => {
    const path = '/admin/tv-fgc';
    expect(accountReturnTo(path)).toBe(path);
    for (const suffix of ['?next=//evil.test', '#x', '/../account', '/']) {
      expect(accountReturnTo(path + suffix)).toBe('/');
    }
    const original = environment.tvAdminEnabled;
    try {
      environment.tvAdminEnabled = false;
      expect(accountReturnTo(path)).toBe('/');
    } finally {
      environment.tvAdminEnabled = original;
    }
  });
  it('rejects external URLs, queries, fragments and invalid league IDs', () => {
    for (const path of [null, '//evil.test', 'https://evil.test', '/leaderboards/0/register', '/leaderboards/1e3/register',
      '/leaderboards/2147483648/register', '/leaderboards/71/register?next=//evil.test', '/feeds#x', '/admin/vip-sources?next=//evil.test', '/admin/vip-sources/../account']) expect(accountReturnTo(path)).toBe('/');
  });
});
