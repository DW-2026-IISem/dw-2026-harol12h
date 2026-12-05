import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ParamMap } from '@angular/router';

import { toNumber } from '../../../core/models/api.model';
import { Product } from '../../../core/models/product.model';
import { StorefrontApi } from '../services/storefront-api';
import { CategoryApi } from '../../categories/category-api';
import { Category } from '../../../core/models/category.model';
import { ProductImage } from '../../../core/models/product.model';
import { optimizedCloudinaryUrl } from '../../../core/utils/cloudinary-image';
import { CollectionApi } from '../../collections/collection-api';
import { Collection } from '../../../core/models/collection.model';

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
  private readonly categoryApi = inject(CategoryApi);
  private readonly collectionApi = inject(CollectionApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private allProducts: Product[] = [];
  readonly products = signal<Product[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly collections = signal<Collection[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly failedProductImages = signal<Set<number>>(new Set());
  readonly search = signal('');
  readonly categoryId = signal<number | null>(null);
  readonly collectionId = signal<number | null>(null);
  readonly gender = signal<'hombre' | 'mujer' | 'unisex' | null>(null);
  readonly minPrice = signal<number | null>(null);
  readonly maxPrice = signal<number | null>(null);
  readonly sort = signal<'recent' | 'price-asc' | 'price-desc' | 'name'>('recent');

  constructor() {
    this.syncQueryParams();
    this.route.queryParamMap.subscribe((params) => {
      this.syncQueryParams(params);
      this.applyFilters(false);
    });

    this.categoryApi.list().subscribe({
      next: (categories) =>
        this.categories.set(categories.filter((category) => category.is_active)),
      error: () => this.categories.set([]),
    });

    this.collectionApi.list().subscribe({
      next: (collections) =>
        this.collections.set(collections.filter((collection) => collection.is_active)),
      error: () => this.collections.set([]),
    });

    this.api.list().subscribe({
      next: (products) => {
        this.allProducts = products.filter((product) => product.status === 'active');
        this.loading.set(false);
        this.applyFilters();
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

  setSearch(value: string): void {
    this.search.set(value);
    this.applyFilters();
  }

  setCategory(value: string): void {
    const id = Number(value);
    this.categoryId.set(Number.isInteger(id) && id > 0 ? id : null);
    this.applyFilters();
  }

  setCollection(value: string): void {
    const id = Number(value);
    this.collectionId.set(Number.isInteger(id) && id > 0 ? id : null);
    this.applyFilters();
  }

  setGender(value: 'hombre' | 'mujer' | 'unisex' | ''): void {
    this.gender.set(value || null);
    this.applyFilters();
  }

  setMinPrice(value: string): void {
    const price = Number(value);
    this.minPrice.set(Number.isFinite(price) && price >= 0 ? price : null);
    this.applyFilters();
  }

  setMaxPrice(value: string): void {
    const price = Number(value);
    this.maxPrice.set(Number.isFinite(price) && price >= 0 ? price : null);
    this.applyFilters();
  }

  setSort(value: 'recent' | 'price-asc' | 'price-desc' | 'name'): void {
    this.sort.set(value);
    this.applyFilters();
  }

  clearFilters(): void {
    this.search.set('');
    this.categoryId.set(null);
    this.collectionId.set(null);
    this.gender.set(null);
    this.minPrice.set(null);
    this.maxPrice.set(null);
    this.sort.set('recent');
    this.applyFilters();
  }

  private syncQueryParams(params: ParamMap = this.route.snapshot.queryParamMap): void {
    this.search.set(params.get('q')?.trim() ?? '');
    const category = Number(params.get('categoria'));
    this.categoryId.set(Number.isInteger(category) && category > 0 ? category : null);
    const collection = Number(params.get('coleccion'));
    this.collectionId.set(Number.isInteger(collection) && collection > 0 ? collection : null);
    const gender = params.get('genero');
    this.gender.set(
      gender === 'hombre' || gender === 'mujer' || gender === 'unisex' ? gender : null,
    );
    const min = Number(params.get('min'));
    const max = Number(params.get('max'));
    this.minPrice.set(Number.isFinite(min) && min > 0 ? min : null);
    this.maxPrice.set(Number.isFinite(max) && max > 0 ? max : null);
    const sort = params.get('orden');
    this.sort.set(
      sort === 'price-asc' || sort === 'price-desc' || sort === 'name' ? sort : 'recent',
    );
  }

  private applyFilters(updateUrl = true): void {
    const term = this.search().trim().toLocaleLowerCase();
    let filtered = this.allProducts.filter((product) => {
      const matchesSearch =
        !term ||
        product.nombre.toLocaleLowerCase().includes(term) ||
        (product.descripcion?.toLocaleLowerCase().includes(term) ?? false);
      const matchesCategory =
        this.categoryId() === null || product.category_id === this.categoryId();
      const matchesCollection =
        this.collectionId() === null ||
        (product.collections?.some((collection) => collection.id === this.collectionId()) ?? false);
      const matchesGender = this.gender() === null || product.commercial_gender === this.gender();
      const price = this.price(product.precio);
      const matchesMin = this.minPrice() === null || price >= this.minPrice()!;
      const matchesMax = this.maxPrice() === null || price <= this.maxPrice()!;
      return (
        matchesSearch &&
        matchesCategory &&
        matchesCollection &&
        matchesGender &&
        matchesMin &&
        matchesMax
      );
    });

    if (this.sort() === 'price-asc') {
      filtered = [...filtered].sort((a, b) => this.price(a.precio) - this.price(b.precio));
    } else if (this.sort() === 'price-desc') {
      filtered = [...filtered].sort((a, b) => this.price(b.precio) - this.price(a.precio));
    } else if (this.sort() === 'name') {
      filtered = [...filtered].sort((a, b) => a.nombre.localeCompare(b.nombre));
    } else {
      filtered = [...filtered].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    }

    this.products.set(filtered);
    if (updateUrl) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          q: this.search().trim() || null,
          categoria: this.categoryId(),
          coleccion: this.collectionId(),
          genero: this.gender(),
          min: this.minPrice(),
          max: this.maxPrice(),
          orden: this.sort() === 'recent' ? null : this.sort(),
        },
        replaceUrl: true,
      });
    }
  }
}
