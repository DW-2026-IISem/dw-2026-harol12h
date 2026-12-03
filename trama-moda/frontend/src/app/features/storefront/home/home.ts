import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { toNumber } from '../../../core/models/api.model';
import { Product } from '../../../core/models/product.model';
import { ProductImage } from '../../../core/models/product.model';
import { optimizedCloudinaryUrl } from '../../../core/utils/cloudinary-image';
import { StorefrontApi } from '../services/storefront-api';

@Component({
  selector: 'app-storefront-home',
  standalone: true,
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './home.html',
  styleUrl: './home.css',
  host: { class: 'block' },
})
export class Home {
  private readonly api = inject(StorefrontApi);

  readonly products = signal<Product[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly failedProductImages = signal<Set<number>>(new Set());

  readonly heroImage =
    'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1800&q=88';
  readonly menImage =
    'https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=900&q=85';
  readonly womenImage =
    'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=900&q=85';
  readonly newImage =
    'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=1200&q=85';

  constructor() {
    this.api.list().subscribe({
      next: (products) => {
        this.products.set(products.filter((product) => product.status === 'active').slice(0, 4));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          error instanceof HttpErrorResponse
            ? 'No pudimos cargar los productos en este momento.'
            : 'Ocurrió un error al cargar los productos.',
        );
      },
    });
  }

  price(value: Product['precio']): number {
    return toNumber(value);
  }

  primaryImage(product: Product): ProductImage | null {
    const images = [...(product.images ?? [])].sort(
      (a, b) =>
        Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order || a.id - b.id,
    );
    return images[0] ?? null;
  }

  displayImageUrl(url: string): string {
    return optimizedCloudinaryUrl(url, 700);
  }

  markProductImageFailed(productId: number): void {
    this.failedProductImages.update((failed) => new Set(failed).add(productId));
  }
}
