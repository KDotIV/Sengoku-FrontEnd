import { accountReturnTo } from './account-return-to';
describe('Account return destinations', () => {
  it('preserves league registration and the supported existing destinations', () => {
    for (const path of ['/leaderboards/71/register', '/feeds/admin', '/bracket-runner', '/account']) expect(accountReturnTo(path)).toBe(path);
  });
  it('rejects external URLs, queries, fragments and invalid league IDs', () => {
    for (const path of [null, '//evil.test', 'https://evil.test', '/leaderboards/0/register', '/leaderboards/1e3/register',
      '/leaderboards/2147483648/register', '/leaderboards/71/register?next=//evil.test', '/feeds#x']) expect(accountReturnTo(path)).toBe('/');
  });
});
