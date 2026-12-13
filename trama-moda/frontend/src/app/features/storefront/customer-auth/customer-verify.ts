import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { toApiMessage } from '../../../core/utils/api-error';
import { CustomerAuth } from './customer-auth.service';

@Component({
  selector: 'app-customer-verify',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './customer-verify.html',
  styleUrl: './customer-auth.css',
  host: { class: 'block' },
})
export class CustomerVerify {
  private readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  readonly loading = signal(false);
  readonly resending = signal(false);
  readonly message = signal('');
  readonly errorMessage = signal('');
  readonly requestMessage =
    'Por seguridad, no indicamos si el correo corresponde a una cuenta pendiente ni confirmamos si el código fue entregado. Si tu cuenta puede verificarse, revisa tu bandeja y spam; si no llega, puedes solicitar otro.';
  readonly form = this.fb.group({
    email: [
      typeof globalThis.history.state?.email === 'string' ? globalThis.history.state.email : '',
      [Validators.required, Validators.email, Validators.maxLength(150)],
    ],
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  submit(): void {
    if (this.loading() || this.resending()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.message.set('');
    this.errorMessage.set('');
    const { email, code } = this.form.getRawValue();
    this.auth.verify(email?.trim().toLowerCase() ?? '', code ?? '').subscribe({
      next: (result) => {
        this.loading.set(false);
        this.message.set(result.message);
        void this.router.navigate(['/iniciar-sesion'], {
          state: { message: result.message, email: email?.trim().toLowerCase() ?? '' },
        });
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(toApiMessage(error));
      },
    });
  }

  resend(): void {
    if (this.loading() || this.resending()) return;
    const emailControl = this.form.controls.email;
    emailControl.markAsTouched();
    if (emailControl.invalid) return;
    this.resending.set(true);
    this.errorMessage.set('');
    this.message.set('');
    this.auth.resend(emailControl.value.trim().toLowerCase()).subscribe({
      next: (result) => {
        this.resending.set(false);
        this.message.set(result.message);
      },
      error: (error: unknown) => {
        this.resending.set(false);
        this.errorMessage.set(toApiMessage(error));
      },
    });
  }
}
