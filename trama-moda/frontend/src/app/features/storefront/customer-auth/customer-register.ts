import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { toApiMessage } from '../../../core/utils/api-error';
import { CustomerAuth } from './customer-auth.service';

function matchingPasswords(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmation = control.get('confirmation')?.value;
  return password === confirmation ? null : { passwordMismatch: true };
}

function maxPasswordBytes(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  return typeof value === 'string' && new TextEncoder().encode(value).length > 72
    ? { maxPasswordBytes: true }
    : null;
}

@Component({
  selector: 'app-customer-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './customer-register.html',
  styleUrl: './customer-auth.css',
  host: { class: 'block' },
})
export class CustomerRegister {
  private readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly form = this.fb.group(
    {
      name: ['', [Validators.required, Validators.maxLength(120), Validators.pattern(/\S/)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
      password: ['', [Validators.required, Validators.minLength(12), maxPasswordBytes]],
      confirmation: ['', Validators.required],
      termsAccepted: [false, Validators.requiredTrue],
    },
    { validators: matchingPasswords },
  );

  submit(): void {
    if (this.loading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    this.loading.set(true);
    this.errorMessage.set('');
    this.auth
      .register({
        name: value.name?.trim() ?? '',
        email: value.email?.trim().toLowerCase() ?? '',
        password: value.password ?? '',
        termsAccepted: true,
      })
      .subscribe({
        next: () => {
          this.loading.set(false);
          void this.router.navigate(['/verificar-correo'], {
            state: { email: value.email?.trim().toLowerCase() ?? '' },
          });
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errorMessage.set(toApiMessage(error));
        },
      });
  }
}
