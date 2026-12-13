import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { CustomerAuth } from '../../features/storefront/customer-auth/customer-auth.service';

export const customerAuthGuard: CanActivateFn = () => {
  const auth = inject(CustomerAuth);
  const router = inject(Router);

  return auth.loadProfile().pipe(
    map(() => true),
    catchError(() => of(router.createUrlTree(['/iniciar-sesion']))),
  );
};
