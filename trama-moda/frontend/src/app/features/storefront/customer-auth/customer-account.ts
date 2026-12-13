import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CustomerAuth } from './customer-auth.service';

@Component({
  selector: 'app-customer-account',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './customer-account.html',
  styleUrl: './customer-auth.css',
  host: { class: 'block' },
})
export class CustomerAccountPage {
  readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  readonly loading = signal(false);
  readonly errorMessage = signal('');

  logout(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set('');
    this.auth.logout().subscribe((revoked) => {
      this.loading.set(false);
      if (revoked) {
        void this.router.navigate(['/']);
      } else {
        this.errorMessage.set('No se pudo confirmar el cierre en el servidor.');
      }
    });
  }
}
