import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../../environments/environment';
import { CustomerAuth } from './customer-auth.service';
import { CustomerAuthResponse, CustomerProfile } from './customer-auth.model';

const profile: CustomerProfile = {
  id: 8,
  name: 'Cliente',
  email: 'cliente@example.com',
  status: 'active',
  verifiedAt: '2026-12-01T10:00:00.000Z',
};

describe('CustomerAuth', () => {
  let auth: CustomerAuth;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(CustomerAuth);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('uses credentialed HTTP requests and leaves the anonymous cart untouched on login', () => {
    localStorage.setItem('tramamoda.cart.v1', '[{"productId":7,"variantId":21,"quantity":2}]');
    let loggedIn: CustomerProfile | undefined;
    auth.login(profile.email, 'phrase long enough').subscribe((value) => (loggedIn = value));

    const request = http.expectOne(`${environment.apiUrl}/cuenta-cliente/login`);
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ profile, expiresAt: '2027-01-01T10:00:00.000Z' } satisfies CustomerAuthResponse);

    expect(loggedIn).toEqual(profile);
    expect(auth.profile()).toEqual(profile);
    expect(localStorage.getItem('tramamoda.cart.v1')).toContain('"quantity":2');
    localStorage.removeItem('tramamoda.cart.v1');
  });

  it('requests a profile with credentials and stores it in memory only', () => {
    let loaded: CustomerProfile | undefined;
    auth.loadProfile().subscribe((value) => (loaded = value));

    const refresh = http.expectOne(`${environment.apiUrl}/cuenta-cliente/refresh`);
    expect(refresh.request.withCredentials).toBe(true);
    refresh.flush({ expiresAt: '2027-01-01T10:00:00.000Z' });

    const request = http.expectOne(`${environment.apiUrl}/cuenta-cliente/me`);
    expect(request.request.withCredentials).toBe(true);
    request.flush({ profile });

    expect(loaded).toEqual(profile);
    expect(auth.profile()).toEqual(profile);
  });

  it('uses generic verification requests without persisting OTP data', () => {
    auth.verify(profile.email, '123456').subscribe();
    const request = http.expectOne(`${environment.apiUrl}/cuenta-cliente/verificar`);
    expect(request.request.body).toEqual({ email: profile.email, code: '123456' });
    expect(request.request.withCredentials).toBe(true);
    request.flush({ message: 'Correo verificado.' });
    expect(localStorage.getItem('tramamoda.session.v1')).toBeNull();
  });

  it('posts registration to the configured backend and only resolves on HTTP success', () => {
    const input = {
      name: 'Cliente',
      email: 'cliente@example.com',
      password: 'frase segura 12',
      termsAccepted: true as const,
    };
    let response: unknown;
    auth.register(input).subscribe((value) => (response = value));

    const request = http.expectOne(`${environment.apiUrl}/cuenta-cliente/registro`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(input);
    expect(request.request.withCredentials).toBe(true);
    request.flush({ message: 'Solicitud recibida.' });

    expect(response).toEqual({ message: 'Solicitud recibida.' });
  });

  it('allows requesting another code for a pending account', () => {
    let response: unknown;
    auth.resend(profile.email).subscribe((value) => (response = value));

    const request = http.expectOne(`${environment.apiUrl}/cuenta-cliente/reenviar`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: profile.email });
    request.flush({ message: 'Solicitud recibida.' });

    expect(response).toEqual({ message: 'Solicitud recibida.' });
  });
});
