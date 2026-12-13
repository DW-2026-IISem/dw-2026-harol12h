import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CustomerAuth } from './customer-auth.service';
import { CustomerLogin } from './customer-login';

describe('CustomerLogin', () => {
  let fixture: ComponentFixture<CustomerLogin>;
  let auth: { login: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    globalThis.history.replaceState(
      { message: 'Correo verificado. Ya puedes iniciar sesión.', email: 'cliente@gmail.com' },
      '',
    );
    auth = { login: vi.fn(() => of({})) };
    await TestBed.configureTestingModule({
      imports: [CustomerLogin],
      providers: [provideRouter([]), { provide: CustomerAuth, useValue: auth }],
    }).compileComponents();
    fixture = TestBed.createComponent(CustomerLogin);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
    globalThis.history.replaceState({}, '');
  });

  it('clears the verification notice, shows only the current login error, and blocks duplicate requests', () => {
    const pending = new Subject<unknown>();
    auth.login.mockReturnValue(pending);
    fixture.componentInstance.form.setValue({
      email: 'Cliente@Gmail.com',
      password: 'frase segura 12',
    });

    fixture.componentInstance.submit();
    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(auth.login).toHaveBeenCalledTimes(1);
    expect(auth.login).toHaveBeenCalledWith('cliente@gmail.com', 'frase segura 12');
    expect(fixture.componentInstance.statusMessage()).toBe('');
    expect(fixture.componentInstance.loading()).toBe(true);

    pending.error(
      new HttpErrorResponse({
        status: 401,
        error: { error: 'Credenciales no válidas o cuenta pendiente de verificación.' },
      }),
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.componentInstance.errorMessage()).toContain('Revisa el correo y la contraseña');
    expect(fixture.nativeElement.querySelector('.notice.success')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notice.error')).not.toBeNull();
  });
});
