import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { toNumber } from '../../../core/models/api.model';
import { Product } from '../../../core/models/product.model';
import { StorefrontApi } from '../services/storefront-api';

@Component({
  selector: 'app-storefront-catalog',
  standalone: true,
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './catalog.html',
  styleUrl: './catalog.css',
  host: { class: 'block' },
})
export class Catalog {
  private readonly api = inject(StorefrontApi);

  readonly products = signal<Product[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');

  constructor() {
    this.api.list().subscribe({
      next: (products) => {
        this.products.set(products.filter((product) => product.status === 'active'));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          error instanceof HttpErrorResponse
            ? 'No pudimos cargar el catálogo en este momento.'
            : 'Ocurrió un error al cargar el catálogo.',
        );
      },
    });
  }

  price(value: Product['precio']): number {
    return toNumber(value);
  }
}
