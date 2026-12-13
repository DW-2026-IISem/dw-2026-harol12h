import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { toApiMessage } from '../../../core/utils/api-error';
import { CustomerAuth } from './customer-auth.service';

@Component({
  selector: 'app-customer-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './customer-login.html',
  styleUrl: './customer-auth.css',
  host: { class: 'block' },
})
export class CustomerLogin {
  private readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly statusMessage = signal(
    typeof globalThis.history.state?.message === 'string' ? globalThis.history.state.message : '',
  );
  readonly form = this.fb.group({
    email: [
      typeof globalThis.history.state?.email === 'string' ? globalThis.history.state.email : '',
      [Validators.required, Validators.email, Validators.maxLength(150)],
    ],
    password: ['', Validators.required],
  });

  submit(): void {
    if (this.loading()) return;
    this.statusMessage.set('');
    this.errorMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    const { email, password } = this.form.getRawValue();
    this.auth.login(email?.trim().toLowerCase() ?? '', password ?? '').subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl(this.safeReturnUrl());
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          error instanceof HttpErrorResponse && error.status === 401
            ? 'No se pudo iniciar sesión. Revisa el correo y la contraseña; si acabas de registrarte, verifica primero tu correo.'
            : toApiMessage(error),
        );
      },
    });
  }

  private safeReturnUrl(): string {
    const requested = this.route.snapshot.queryParamMap.get('returnUrl');
    if (!requested || !requested.startsWith('/') || requested.startsWith('//') || requested.includes('\\')) {
      return '/mi-cuenta';
    }
    return requested;
  }
}
