import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { toNumber } from '../../../../core/models/api.model';
import { Product } from '../../../../core/models/product.model';
import { StorefrontApi } from '../../services/storefront-api';
import { ProductImage } from '../../../../core/models/product.model';
import { optimizedCloudinaryUrl } from '../../../../core/utils/cloudinary-image';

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

  readonly product = signal<
    | (Product & {
        category?: { id: number; name: string } | null;
        collections?: Array<{ id: number; nombre: string }>;
        images?: Array<{
          id: number;
          secure_url: string;
          alt_text: string | null;
          sort_order: number;
          is_primary: boolean;
        }>;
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
      })
    | null
  >(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly orderedImages = computed(() =>
    [...(this.product()?.images ?? [])].sort(
      (a, b) =>
        Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order || a.id - b.id,
    ),
  );
  readonly selectedIndex = signal(0);
  readonly selectedImage = computed(() => this.orderedImages()[this.selectedIndex()] ?? null);
  readonly selectedImageFailed = signal(false);
  private pointerStart: { x: number; y: number; pointerId: number } | null = null;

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
        this.selectedIndex.set(0);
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
    const images = [...((product as Product & { images?: ProductImage[] }).images ?? [])].sort(
      (a, b) =>
        Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order || a.id - b.id,
    );
    return images[0] ?? null;
  }

  selectImage(image: ProductImage): void {
    const index = this.orderedImages().findIndex((candidate) => candidate.id === image.id);
    if (index >= 0) {
      this.setSelectedIndex(index);
    }
  }

  navigateImages(direction: -1 | 1): void {
    const imageCount = this.orderedImages().length;
    if (imageCount < 2) {
      return;
    }
    this.setSelectedIndex((this.selectedIndex() + direction + imageCount) % imageCount);
  }

  onGalleryKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.navigateImages(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.navigateImages(1);
    }
  }

  onGalleryPointerDown(event: PointerEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest('button, a')) {
      this.pointerStart = null;
      return;
    }
    this.pointerStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
  }

  onGalleryPointerUp(event: PointerEvent): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) >= 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      this.navigateImages(deltaX < 0 ? 1 : -1);
    }
  }

  clearGalleryPointer(): void {
    this.pointerStart = null;
  }

  markSelectedImageFailed(): void {
    this.selectedImageFailed.set(true);
  }

  displayImageUrl(url: string, width: number): string {
    return optimizedCloudinaryUrl(url, width);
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

  private setSelectedIndex(index: number): void {
    this.selectedIndex.set(index);
    this.selectedImageFailed.set(false);
  }
}
