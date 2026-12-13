import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, of, switchMap, tap, throwError } from 'rxjs';

import { environment } from '../../../../environments/environment';
import {
  CustomerAuthResponse,
  CustomerMessageResponse,
  CustomerProfile,
} from './customer-auth.model';

@Injectable({ providedIn: 'root' })
export class CustomerAuth {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/cuenta-cliente`;
  readonly profile = signal<CustomerProfile | null>(null);

  register(input: {
    name: string;
    email: string;
    password: string;
    termsAccepted: true;
  }): Observable<CustomerMessageResponse> {
    return this.http.post<CustomerMessageResponse>(`${this.base}/registro`, input, {
      withCredentials: true,
    });
  }

  verify(email: string, code: string): Observable<CustomerMessageResponse> {
    return this.http.post<CustomerMessageResponse>(
      `${this.base}/verificar`,
      { email, code },
      { withCredentials: true },
    );
  }

  resend(email: string): Observable<CustomerMessageResponse> {
    return this.http.post<CustomerMessageResponse>(
      `${this.base}/reenviar`,
      { email },
      { withCredentials: true },
    );
  }

  login(email: string, password: string): Observable<CustomerProfile> {
    return this.http
      .post<CustomerAuthResponse>(
        `${this.base}/login`,
        { email, password },
        { withCredentials: true },
      )
      .pipe(
        map((response) => response.profile),
        tap((profile) => this.profile.set(profile)),
      );
  }

  loadProfile(): Observable<CustomerProfile> {
    return this.refresh().pipe(
      switchMap(() => this.requestProfile()),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          return this.requestProfile();
        }
        return throwError(() => error);
      }),
      tap((profile) => this.profile.set(profile)),
      catchError((error: unknown) => {
        this.profile.set(null);
        return throwError(() => error);
      }),
    );
  }

  logout(): Observable<boolean> {
    return this.http
      .post<CustomerMessageResponse>(
        `${this.base}/logout`,
        {},
        { withCredentials: true },
      )
      .pipe(
        map(() => true),
        catchError(() => of(false)),
        tap(() => this.profile.set(null)),
      );
  }

  private requestProfile(): Observable<CustomerProfile> {
    return this.http
      .get<{ profile: CustomerProfile }>(`${this.base}/me`, { withCredentials: true })
      .pipe(map((response) => response.profile));
  }

  private refresh(): Observable<void> {
    return this.http
      .post<{ expiresAt: string }>(`${this.base}/refresh`, {}, { withCredentials: true })
      .pipe(map(() => undefined));
  }
}
