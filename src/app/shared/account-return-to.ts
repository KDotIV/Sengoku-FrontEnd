import { tvAdminEnabled } from './tv-admin-enabled';

/** Only allow known in-app destinations; query strings and external URLs are rejected. */
export function accountReturnTo(value: string | null): string {
  if (value === '/admin/tv-fgc' && tvAdminEnabled()) return value;
  if (value && ['/bracket-runner', '/bracket-runner/imports', '/user-register', '/account', '/feeds', '/feeds/admin', '/admin/vip-sources'].includes(value)) return value;
  if (value && /^\/bracket-runner\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)) return value;
  if (value && /^\/leaderboards\/[1-9]\d*\/register$/.test(value) && Number(value.split('/')[2]) <= 2147483647) return value;
  return '/';
}
