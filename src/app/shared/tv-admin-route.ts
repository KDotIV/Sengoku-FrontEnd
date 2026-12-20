import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { environment } from '../../environments/environment-api';
import { UserService } from '../services/user.service';
import { tvAdminEnabled, tvAdministrator } from './tv-admin-enabled';

export const matchTvAdmin: CanMatchFn = () => {
  if (!tvAdminEnabled()) return false;
  // Keep the disposable local sign-in exercise. Hosted guests sign in
  // before the admin component loads, including on direct navigation.
  if (!environment.production) return true;
  const users = inject(UserService);
  const router = inject(Router);
  const session = users.ready() ? users.restoreSession() : users.initialize();
  return session.pipe(
    map(() => {
      const account = users.account();
      if (!account) return router.createUrlTree(['/user-login'], { queryParams: { returnTo: '/admin/tv-fgc' } });
      return tvAdministrator(account) ? true : router.createUrlTree(['/account']);
    }),
    catchError(() => of(router.createUrlTree(['/account'])))
  );
};
