import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateChildFn = (_, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const login = router.createUrlTree(['/login'], { queryParams: { volverA: state.url } });
  if (!auth.token) {
    auth.logout(false);
    return login;
  }
  return auth.consultarPerfil().pipe(
    map(() => true),
    catchError((err: HttpErrorResponse) => of(err.status === 401 ? login : router.createUrlTree(['/']))),
  );
};
