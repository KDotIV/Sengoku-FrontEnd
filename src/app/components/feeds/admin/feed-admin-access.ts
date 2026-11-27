import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { UserService } from '../../../services/user.service';

@Injectable()
export class FeedAdminAccess {
  readonly users = inject(UserService);
  readonly denied = signal(false);
  readonly allowed = computed(() => this.users.ready() && !!this.users.account()?.isAdmin && !this.denied());
  reject(error: unknown): boolean {
    if (error instanceof HttpErrorResponse && [401, 403].includes(error.status)) {
      this.denied.set(true);
      return true;
    }
    return false;
  }
}
