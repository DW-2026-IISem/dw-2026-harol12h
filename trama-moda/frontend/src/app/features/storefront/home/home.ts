import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe } from '@angular/common';
import { AfterViewInit, Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { toNumber } from '../../../core/models/api.model';
import { Product } from '../../../core/models/product.model';
import { ProductImage } from '../../../core/models/product.model';
import { optimizedCloudinaryUrl } from '../../../core/utils/cloudinary-image';
import { StorefrontApi } from '../services/storefront-api';
import { Category } from '../../../core/models/category.model';
import { Collection } from '../../../core/models/collection.model';

interface CategoryCard {
  category: Category;
  product: Product | null;
}

@Component({
  selector: 'app-storefront-home',
  standalone: true,
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './home.html',
  styleUrl: './home.css',
  host: { class: 'block' },
})
export class Home implements AfterViewInit {
  private readonly api = inject(StorefrontApi);
  @ViewChild('categoryTrack') categoryTrack?: ElementRef<HTMLDivElement>;

  readonly products = signal<Product[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly failedProductImages = signal<Set<number>>(new Set());
  readonly categories = signal<CategoryCard[]>([]);
  private readonly categoryDefinitions = signal<Category[]>([]);
  readonly collections = signal<Collection[]>([]);
  readonly featuredProduct = signal<Product | null>(null);
  readonly bestSellers = signal<Product[]>([]);
  readonly bestSellersConfirmed = signal(false);
  readonly categoryCanPrev = signal(false);
  readonly categoryCanNext = signal(false);

  // Recursos editoriales provisionales; pueden sustituirse por activos autorizados sin cambiar la lógica.
  readonly heroImage =
    'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1800&q=88';
  readonly autumnImage =
    'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=1200&q=85';
  readonly beautyImage =
    'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1200&q=85';

  constructor() {
    this.api.list().subscribe({
      next: (products) => {
        const active = products.filter((product) => product.status === 'active');
        this.products.set(active);
        this.prepareFeatured(active);
        this.prepareCategoryCards(active, this.categoryDefinitions());
        if (!this.bestSellersConfirmed()) {
          this.bestSellers.set(active.slice(0, 6));
        }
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
    this.api.categories().subscribe({
      next: (categories) => {
        const active = categories.filter((category) => category.is_active);
        this.categoryDefinitions.set(active);
        this.prepareCategoryCards(this.products(), active);
      },
      error: () => this.categories.set([]),
    });
    this.api.collections().subscribe({
      next: (collections) => this.collections.set(collections.filter((item) => item.is_active)),
      error: () => this.collections.set([]),
    });
    this.api.bestSellers().subscribe({
      next: (products) => {
        this.bestSellersConfirmed.set(products.length > 0);
        this.bestSellers.set(products.length > 0 ? products : this.products().slice(0, 6));
      },
      error: () => {
        this.bestSellersConfirmed.set(false);
        this.bestSellers.set(this.products().slice(0, 6));
      },
    });
  }

  ngAfterViewInit(): void {
    queueMicrotask(() => this.updateCategoryArrows());
  }

  scrollCategories(direction: -1 | 1): void {
    const track = this.categoryTrack?.nativeElement;
    if (!track) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({
      left: direction * Math.max(220, track.clientWidth * 0.75),
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }

  updateCategoryArrows(): void {
    const track = this.categoryTrack?.nativeElement;
    if (!track) return;
    this.categoryCanPrev.set(track.scrollLeft > 2);
    this.categoryCanNext.set(track.scrollLeft + track.clientWidth < track.scrollWidth - 2);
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

  private prepareFeatured(products: Product[]): void {
    const candidates = products
      .filter((product) => product.is_featured && this.primaryImage(product))
      .sort((a, b) => a.id - b.id);
    this.featuredProduct.set(candidates[0] ?? null);
  }

  private prepareCategoryCards(products: Product[], categories?: Category[]): void {
    if (categories) {
      const cards = categories
        .map((category) => {
          const categoryProducts = products
            .filter((product) => product.category_id === category.id)
            .sort((a, b) => a.id - b.id);
          return {
            category,
            product: categoryProducts.find((product) => this.primaryImage(product)) ?? null,
          } satisfies CategoryCard;
        })
        .sort(
          (a, b) =>
            products.filter((product) => product.category_id === b.category.id).length -
              products.filter((product) => product.category_id === a.category.id).length ||
            a.category.id - b.category.id,
        )
        .slice(0, 6);
      this.categories.set(cards);
      queueMicrotask(() => this.updateCategoryArrows());
    }
  }

  collectionLink(name: string): string {
    const normalized = name.trim().toLocaleLowerCase('es');
    const collection = this.collections().find(
      (item) => item.nombre.trim().toLocaleLowerCase('es') === normalized,
    );
    return collection ? `/catalogo?coleccion=${collection.id}` : '/catalogo';
  }

  collectionExists(name: string): boolean {
    const normalized = name.trim().toLocaleLowerCase('es');
    return this.collections().some(
      (item) => item.nombre.trim().toLocaleLowerCase('es') === normalized,
    );
  }

  collectionId(name: string): number | null {
    const normalized = name.trim().toLocaleLowerCase('es');
    return (
      this.collections().find((item) => item.nombre.trim().toLocaleLowerCase('es') === normalized)
        ?.id ?? null
    );
  }
}
