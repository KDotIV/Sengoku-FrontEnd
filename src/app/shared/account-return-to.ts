/** Only allow known in-app destinations; query strings and external URLs are rejected. */
export function accountReturnTo(value: string | null): string {
  if (value && ['/bracket-runner', '/user-register', '/account', '/feeds', '/feeds/admin'].includes(value)) return value;
  if (value && /^\/leaderboards\/[1-9]\d*\/register$/.test(value) && Number(value.split('/')[2]) <= 2147483647) return value;
  return '/';
}
