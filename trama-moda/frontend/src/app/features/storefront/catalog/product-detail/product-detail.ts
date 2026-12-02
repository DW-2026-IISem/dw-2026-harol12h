import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { toNumber } from '../../../../core/models/api.model';
import { Product } from '../../../../core/models/product.model';
import { StorefrontApi } from '../../services/storefront-api';

@Component({
  selector: 'app-storefront-product-detail',
  standalone: true,
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.css',
  host: { class: 'block' },
})
export class ProductDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(StorefrontApi);

  readonly product = signal<Product | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id < 1) {
      this.loading.set(false);
      this.errorMessage.set('El producto solicitado no existe.');
      return;
    }

    this.api.get(id).subscribe({
      next: (product) => {
        this.product.set(product.status === 'active' ? product : null);
        this.loading.set(false);
        if (product.status !== 'active') {
          this.errorMessage.set('Este producto no está disponible.');
        }
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('No encontramos el producto solicitado.');
      },
    });
  }

  price(value: Product['precio']): number {
    return toNumber(value);
  }
}
