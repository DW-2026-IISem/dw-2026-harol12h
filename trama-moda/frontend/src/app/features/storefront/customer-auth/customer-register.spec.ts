import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CustomerAuth } from './customer-auth.service';
import { CustomerRegister } from './customer-register';

describe('CustomerRegister', () => {
  let fixture: ComponentFixture<CustomerRegister>;
  let auth: { register: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    auth = { register: vi.fn(() => of({ message: 'ok' })) };
    await TestBed.configureTestingModule({
      imports: [CustomerRegister],
      providers: [provideRouter([]), { provide: CustomerAuth, useValue: auth }],
    }).compileComponents();
    fixture = TestBed.createComponent(CustomerRegister);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
  });

  it('requires matching 12-character passwords and explicit terms acceptance', () => {
    fixture.componentInstance.form.setValue({
      name: 'Cliente',
      email: 'cliente@example.com',
      password: 'frase segura 12',
      confirmation: 'frase distinta',
      termsAccepted: false,
    });

    fixture.componentInstance.submit();

    expect(auth.register).not.toHaveBeenCalled();
    expect(fixture.componentInstance.form.hasError('passwordMismatch')).toBe(true);
  });

  it('sends normalized registration data and proceeds to email verification', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.componentInstance.form.setValue({
      name: '  Cliente  ',
      email: 'Cliente@Example.COM',
      password: 'frase segura 12',
      confirmation: 'frase segura 12',
      termsAccepted: true,
    });

    fixture.componentInstance.submit();

    expect(auth.register).toHaveBeenCalledWith({
      name: 'Cliente',
      email: 'cliente@example.com',
      password: 'frase segura 12',
      termsAccepted: true,
    });
    expect(navigate).toHaveBeenCalledWith(['/verificar-correo'], {
      state: { email: 'cliente@example.com' },
    });
  });

  it('prevents duplicate submissions and shows a network error without navigating', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const pending = new Subject<{ message: string }>();
    auth.register.mockReturnValue(pending);
    fixture.componentInstance.form.setValue({
      name: 'Cliente',
      email: 'cliente@example.com',
      password: 'frase segura 12',
      confirmation: 'frase segura 12',
      termsAccepted: true,
    });

    fixture.componentInstance.submit();
    fixture.componentInstance.submit();

    expect(auth.register).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.loading()).toBe(true);
    pending.error(new HttpErrorResponse({ status: 0, statusText: 'Network Error' }));

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.componentInstance.errorMessage()).toContain('No se pudo conectar');
    expect(navigate).not.toHaveBeenCalled();
  });
});
