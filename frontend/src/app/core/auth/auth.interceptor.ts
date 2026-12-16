import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/** A 401 from these means "wrong email or password", not "your session ended". */
const isAuthEndpoint = (url: string) => /\/auth\/(login|register)(\?|$)/.test(url);

/**
 * Adds the bearer token to calls to our own API only (never to other sites), and signs the user
 * out when the API says the token is no longer valid.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const isApiCall = request.url.startsWith(environment.apiUrl);

  const token = isApiCall ? auth.token() : null;
  const outgoing = token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (
        isApiCall &&
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isAuthEndpoint(request.url)
      ) {
        auth.sessionExpired();
      }
      return throwError(() => error);
    }),
  );
};
