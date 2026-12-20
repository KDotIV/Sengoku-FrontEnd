import { environment } from '../../environments/environment-api';
import type { AccountIdentity } from '../services/user.service';

/** The only hosted UI/Provider pair. Never enable on a preview, alias or custom port. */
export function tvAdminEnabled(origin = location.origin): boolean {
  if (environment.tvAdminEnabled !== true) return false;
  if (environment.production) {
    return origin === 'https://battleledger.io' &&
      environment.apiUrl === 'https://sengoku-alexandria-qa.azurewebsites.net/api';
  }
  return environment.apiUrl === '/api' &&
    /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin);
}

export function tvAdministrator(account: AccountIdentity | null): account is AccountIdentity {
  return account?.isAdmin === true && Number.isSafeInteger(account.userId) && account.userId > 0;
}
