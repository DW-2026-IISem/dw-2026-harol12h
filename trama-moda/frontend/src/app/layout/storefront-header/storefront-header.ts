import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Collection } from '../../core/models/collection.model';
import { StorefrontApi } from '../../features/storefront/services/storefront-api';
import { CartService } from '../../features/storefront/cart/cart.service';

@Component({
  selector: 'app-storefront-header',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './storefront-header.html',
  styleUrl: './storefront-header.css',
  host: { class: 'block' },
})
export class StorefrontHeader {
  readonly menuOpen = signal(false);
  readonly searchOpen = signal(false);
  readonly searchTerm = signal('');
  readonly collections = signal<Collection[]>([]);
  private readonly router = inject(Router);
  private readonly api = inject(StorefrontApi);
  readonly cart = inject(CartService);

  constructor() {
    this.api.collections().subscribe({
      next: (collections) => this.collections.set(collections.filter((item) => item.is_active)),
      error: () => this.collections.set([]),
    });
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  toggleSearch(): void {
    this.searchOpen.update((open) => !open);
  }

  submitSearch(): void {
    const term = this.searchTerm().trim();
    if (!term) {
      return;
    }
    this.searchOpen.set(false);
    this.closeMenu();
    void this.router.navigate(['/catalogo'], { queryParams: { q: term } });
  }

  clearSearch(): void {
    this.searchTerm.set('');
  }
}
