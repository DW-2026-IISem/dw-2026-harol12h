import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { toNumber } from '../../../../core/models/api.model';
import { Product } from '../../../../core/models/product.model';
import { StorefrontApi } from '../../services/storefront-api';
import { ProductImage } from '../../../../core/models/product.model';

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

  readonly product = signal<(Product & {
    category?: { id: number; name: string } | null;
    collections?: Array<{ id: number; nombre: string }>;
    images?: Array<{ id: number; secure_url: string; alt_text: string | null; sort_order: number; is_primary: boolean }>;
    variants?: Array<{
      id: number;
      nombre: string;
      descripcion: string | null;
      talla: string | null;
      color: string | null;
      sku: string | null;
      is_active: boolean;
      inventories?: Array<{ stock: number; is_active: boolean }>;
    }>;
  }) | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly selectedImage = signal<ProductImage | null>(null);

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
        this.selectedImage.set(this.primaryImage(product));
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

  primaryImage(product: Product): ProductImage | null {
    const images = [...((product as Product & { images?: ProductImage[] }).images ?? [])].sort((a, b) =>
      Number(b.is_primary) - Number(a.is_primary) ||
      a.sort_order - b.sort_order ||
      a.id - b.id,
    );
    return images[0] ?? null;
  }

  selectImage(image: ProductImage): void {
    this.selectedImage.set(image);
  }

  availability(): 'unknown' | 'available' | 'out-of-stock' {
    const variants = this.product()?.variants ?? [];
    if (variants.length === 0) {
      return 'unknown';
    }
    const stocks = variants.flatMap((variant) => variant.inventories ?? []);
    if (stocks.length === 0) {
      return 'unknown';
    }
    return stocks.reduce((total, inventory) => total + (Number(inventory.stock) || 0), 0) > 0
      ? 'available'
      : 'out-of-stock';
  }

  stockForVariant(variant: {
    inventories?: Array<{ stock: number; is_active: boolean }>;
  }): number | null {
    const inventories = variant.inventories ?? [];
    if (inventories.length === 0) {
      return null;
    }
    return inventories.reduce((total, inventory) => total + (Number(inventory.stock) || 0), 0);
  }
}
