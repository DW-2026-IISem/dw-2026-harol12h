import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { toNumber } from '../../../../core/models/api.model';
import { Product } from '../../../../core/models/product.model';
import { ProductVariant } from '../../../../core/models/variant.model';
import { StorefrontApi } from '../../services/storefront-api';
import { ProductImage } from '../../../../core/models/product.model';
import { optimizedCloudinaryUrl } from '../../../../core/utils/cloudinary-image';
import { CartService } from '../../cart/cart.service';

type VariantAttribute = 'talla' | 'color';
type SelectionState =
  | 'selection-required'
  | 'missing-combination'
  | 'duplicate-combination'
  | 'available'
  | 'out-of-stock'
  | 'unconfigured'
  | 'inconsistent';

interface VariantOption {
  key: string;
  label: string;
}

interface VariantCombination {
  key: string;
  size: VariantOption;
  color: VariantOption;
  variants: ProductVariant[];
}

interface InventorySummary {
  state: 'available' | 'out-of-stock' | 'unconfigured' | 'inconsistent';
  units: number | null;
}

const COLOR_SWATCHES: Readonly<Record<string, string>> = {
  negro: '#171717',
  blanco: '#ffffff',
  azul: '#2563eb',
  'azul marino': '#1e3a5f',
  rojo: '#dc2626',
  verde: '#15803d',
  beige: '#d8c3a5',
  gris: '#808080',
  amarillo: '#eab308',
  marron: '#8b5e3c',
  cafe: '#8b5e3c',
  marrón: '#8b5e3c',
  café: '#8b5e3c',
  rosado: '#ec4899',
  morado: '#7e22ce',
  naranja: '#ea580c',
};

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
  readonly cart = inject(CartService);
  readonly cartQuantity = signal(1);
  readonly cartMessage = signal('');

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
        variants?: ProductVariant[];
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
  readonly activeVariants = computed(() =>
    (this.product()?.variants ?? []).filter((variant) => variant.is_active),
  );
  readonly sizeOptions = computed(() => this.variantOptions('talla'));
  readonly colorOptions = computed(() => this.variantOptions('color'));
  readonly combinations = computed(() => this.buildCombinations());
  readonly duplicateCombinations = computed(() =>
    [...this.combinations().values()].filter((combination) => combination.variants.length > 1),
  );
  readonly incompleteVariantCount = computed(
    () =>
      this.activeVariants().filter(
        (variant) =>
          !this.normalizedLabel(variant.talla, 'talla') ||
          !this.normalizedLabel(variant.color, 'color'),
      ).length,
  );
  readonly hasCompleteCombinations = computed(() => this.combinations().size > 0);
  readonly selectedSizeKey = signal<string | null>(null);
  readonly selectedColorKey = signal<string | null>(null);
  readonly selectedSize = computed(
    () => this.sizeOptions().find((option) => option.key === this.selectedSizeKey()) ?? null,
  );
  readonly selectedColor = computed(
    () => this.colorOptions().find((option) => option.key === this.selectedColorKey()) ?? null,
  );
  readonly selectedVariant = computed(() => {
    const combination = this.currentCombination();
    return combination?.variants.length === 1 ? combination.variants[0] : null;
  });
  readonly selectionState = computed<SelectionState>(() => {
    const sizeKey = this.selectedSizeKey();
    const colorKey = this.selectedColorKey();
    if (sizeKey === null || colorKey === null) {
      return 'selection-required';
    }

    const combination = this.combinations().get(this.combinationKey(sizeKey, colorKey));
    if (!combination) {
      return 'missing-combination';
    }
    if (combination.variants.length > 1) {
      return 'duplicate-combination';
    }
    return this.inventorySummary(combination.variants[0]).state;
  });
  readonly availability = computed<InventorySummary | null>(() => {
    const variant = this.selectedVariant();
    return variant ? this.inventorySummary(variant) : null;
  });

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
        this.initializeVariantSelection();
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

  selectSize(key: string): void {
    if (this.sizeOptions().some((option) => option.key === key)) {
      this.selectedSizeKey.set(key);
    }
  }

  selectColor(key: string): void {
    if (this.colorOptions().some((option) => option.key === key)) {
      this.selectedColorKey.set(key);
    }
  }

  isSizeCompatible(sizeKey: string): boolean {
    const colorKey = this.selectedColorKey();
    return colorKey === null || this.combinations().has(this.combinationKey(sizeKey, colorKey));
  }

  isColorCompatible(colorKey: string): boolean {
    const sizeKey = this.selectedSizeKey();
    return sizeKey === null || this.combinations().has(this.combinationKey(sizeKey, colorKey));
  }

  colorSwatch(colorKey: string): string | null {
    return COLOR_SWATCHES[colorKey] ?? null;
  }

  selectionMessage(): string {
    if (this.activeVariants().length === 0) {
      return 'Este producto no tiene variantes activas registradas.';
    }
    if (!this.hasCompleteCombinations()) {
      return 'No hay combinaciones con talla y color configurados.';
    }

    switch (this.selectionState()) {
      case 'selection-required':
        return 'Selecciona una talla y un color para consultar la disponibilidad.';
      case 'missing-combination':
        return 'Esta combinación no está disponible en el catálogo. Elige otra talla o color.';
      case 'duplicate-combination':
        return 'Esta combinación tiene variantes duplicadas y no se puede seleccionar con seguridad.';
      case 'available': {
        const units = this.availability()?.units ?? 0;
        return `Disponible — ${units} ${units === 1 ? 'unidad' : 'unidades'}`;
      }
      case 'out-of-stock':
        return 'Agotado en este momento.';
      case 'unconfigured':
        return 'Disponibilidad pendiente de configurar.';
      case 'inconsistent':
        return 'No se puede confirmar la disponibilidad por datos de inventario inconsistentes.';
    }
  }

  cartMaximum(): number {
    const units = this.availability()?.units;
    return units !== null && units !== undefined ? Math.min(units, 99) : 1;
  }

  canAddToCart(): boolean {
    const variant = this.selectedVariant();
    const units = this.availability()?.units;
    return (
      this.product()?.status === 'active' &&
      !!variant &&
      variant.is_active &&
      this.selectionState() === 'available' &&
      units !== null &&
      units !== undefined &&
      units > 0 &&
      this.cartQuantity() >= 1 &&
      this.cartQuantity() <= units
    );
  }

  increaseCartQuantity(): void {
    if (this.cartQuantity() < this.cartMaximum()) {
      this.cartQuantity.update((quantity) => quantity + 1);
      this.cartMessage.set('');
    }
  }

  decreaseCartQuantity(): void {
    if (this.cartQuantity() > 1) {
      this.cartQuantity.update((quantity) => quantity - 1);
      this.cartMessage.set('');
    }
  }

  addToCart(): void {
    const product = this.product();
    const variant = this.selectedVariant();
    const units = this.availability()?.units;
    if (!product || !variant || units === null || units === undefined || !this.canAddToCart()) {
      this.cartMessage.set('Selecciona una combinación disponible antes de agregarla.');
      return;
    }
    const current = this.cart
      .items()
      .find((item) => item.productId === product.id && item.variantId === variant.id);
    const stockAvailable = units - (current?.quantity ?? 0);
    if (stockAvailable < this.cartQuantity()) {
      this.cartMessage.set(
        stockAvailable > 0
          ? `Solo puedes agregar ${stockAvailable} unidad(es) adicionales.`
          : 'Ya agregaste todas las unidades disponibles de esta variante.',
      );
      return;
    }
    const result = this.cart.add(product.id, variant.id, this.cartQuantity(), units);
    this.cartMessage.set(result.message);
  }

  private variantOptions(attribute: VariantAttribute): VariantOption[] {
    const options = new Map<string, VariantOption>();
    for (const variant of this.activeVariants()) {
      const label = this.normalizedLabel(variant[attribute], attribute);
      if (label && !options.has(label.key)) {
        options.set(label.key, label);
      }
    }
    return [...options.values()];
  }

  private normalizedLabel(
    value: string | null | undefined,
    attribute: VariantAttribute,
  ): VariantOption | null {
    const trimmed = value?.trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      return null;
    }
    const key = trimmed.toLocaleLowerCase('es');
    const label =
      attribute === 'talla'
        ? trimmed.toLocaleUpperCase('es')
        : `${trimmed[0].toLocaleUpperCase('es')}${trimmed.slice(1).toLocaleLowerCase('es')}`;
    return { key, label };
  }

  private buildCombinations(): Map<string, VariantCombination> {
    const combinations = new Map<string, VariantCombination>();
    for (const variant of this.activeVariants()) {
      const size = this.normalizedLabel(variant.talla, 'talla');
      const color = this.normalizedLabel(variant.color, 'color');
      if (!size || !color) {
        continue;
      }

      const key = this.combinationKey(size.key, color.key);
      const existing = combinations.get(key);
      if (existing) {
        existing.variants.push(variant);
      } else {
        combinations.set(key, { key, size, color, variants: [variant] });
      }
    }
    return combinations;
  }

  private combinationKey(sizeKey: string, colorKey: string): string {
    return JSON.stringify([sizeKey, colorKey]);
  }

  private currentCombination(): VariantCombination | null {
    const sizeKey = this.selectedSizeKey();
    const colorKey = this.selectedColorKey();
    if (sizeKey === null || colorKey === null) {
      return null;
    }
    return this.combinations().get(this.combinationKey(sizeKey, colorKey)) ?? null;
  }

  private inventorySummary(variant: ProductVariant): InventorySummary {
    const inventories = (variant.inventories ?? []).filter((inventory) => inventory.is_active);
    if (inventories.length === 0) {
      return { state: 'unconfigured', units: null };
    }

    let units = 0;
    for (const inventory of inventories) {
      if (!Number.isSafeInteger(inventory.stock) || inventory.stock < 0) {
        return { state: 'inconsistent', units: null };
      }
      units += inventory.stock;
      if (!Number.isSafeInteger(units)) {
        return { state: 'inconsistent', units: null };
      }
    }
    return units > 0 ? { state: 'available', units } : { state: 'out-of-stock', units: 0 };
  }

  private initializeVariantSelection(): void {
    const uniqueCombinations = [...this.combinations().values()].filter(
      (combination) => combination.variants.length === 1,
    );
    const available = uniqueCombinations.find(
      (combination) => this.inventorySummary(combination.variants[0]).state === 'available',
    );
    const initial = available ?? uniqueCombinations[0];
    if (initial) {
      this.selectedSizeKey.set(initial.size.key);
      this.selectedColorKey.set(initial.color.key);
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

  private setSelectedIndex(index: number): void {
    this.selectedIndex.set(index);
    this.selectedImageFailed.set(false);
  }
}
