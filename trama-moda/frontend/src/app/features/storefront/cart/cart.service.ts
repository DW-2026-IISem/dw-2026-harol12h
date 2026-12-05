import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { Product } from '../../../core/models/product.model';
import { toNumber } from '../../../core/models/api.model';
import { optimizedCloudinaryUrl } from '../../../core/utils/cloudinary-image';
import { StorefrontApi } from '../services/storefront-api';
import { CartDisplayItem, CartItem, CartLineState } from './cart.model';

const STORAGE_KEY = 'tramamoda.cart.v1';
const MAX_QUANTITY = 99;

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly api = inject(StorefrontApi);
  readonly storageWarning = signal('');
  readonly items = signal<CartItem[]>(this.restore());
  readonly displayItems = signal<CartDisplayItem[]>([]);
  readonly validating = signal(false);
  readonly itemCount = computed(() =>
    this.items().reduce((total, item) => total + item.quantity, 0),
  );
  readonly lineCount = computed(() => this.items().length);
  readonly subtotal = computed(() =>
    this.displayItems().reduce((total, item) => {
      if (item.state !== 'available') return total;
      return total + item.unitPrice * item.quantity;
    }, 0),
  );

  add(
    productId: number,
    variantId: number,
    quantity = 1,
    availableStock: number,
  ): {
    ok: boolean;
    message: string;
  } {
    if (
      !Number.isInteger(productId) ||
      productId < 1 ||
      !Number.isInteger(variantId) ||
      variantId < 1 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isSafeInteger(availableStock) ||
      availableStock < 1
    ) {
      return { ok: false, message: 'La variante no tiene una cantidad disponible válida.' };
    }

    const items = this.items();
    const existing = items.find(
      (item) => item.productId === productId && item.variantId === variantId,
    );
    const nextQuantity = existing ? existing.quantity + quantity : quantity;
    if (nextQuantity > Math.min(MAX_QUANTITY, availableStock)) {
      return {
        ok: false,
        message: `Solo puedes agregar hasta ${Math.min(MAX_QUANTITY, availableStock)} unidades de esta variante.`,
      };
    }

    const next = existing
      ? items.map((item) =>
          item.productId === productId && item.variantId === variantId
            ? { ...item, quantity: nextQuantity }
            : item,
        )
      : [...items, { productId, variantId, quantity }];
    this.items.set(next);
    this.persist(next);
    return { ok: true, message: 'Producto agregado al carrito.' };
  }

  setQuantity(productId: number, variantId: number, quantity: number): string {
    if (!Number.isInteger(quantity) || quantity < 1) {
      return 'La cantidad debe ser un entero positivo.';
    }
    if (quantity > MAX_QUANTITY) {
      return `La cantidad máxima es ${MAX_QUANTITY}.`;
    }
    const display = this.displayItems().find(
      (item) => item.productId === productId && item.variantId === variantId,
    );
    if (display?.availableStock !== null && display?.availableStock !== undefined) {
      if (quantity > display.availableStock) {
        return `Solo quedan ${display.availableStock} unidades disponibles.`;
      }
    }
    this.items.update((items) =>
      items.map((item) =>
        item.productId === productId && item.variantId === variantId ? { ...item, quantity } : item,
      ),
    );
    this.persist(this.items());
    this.displayItems.update((items) =>
      items.map((item) =>
        item.productId === productId && item.variantId === variantId ? { ...item, quantity } : item,
      ),
    );
    return '';
  }

  remove(productId: number, variantId: number): void {
    const next = this.items().filter(
      (item) => item.productId !== productId || item.variantId !== variantId,
    );
    this.items.set(next);
    this.displayItems.update((items) =>
      items.filter((item) => item.productId !== productId || item.variantId !== variantId),
    );
    this.persist(next);
  }

  clear(): void {
    this.items.set([]);
    this.displayItems.set([]);
    this.persist([]);
  }

  revalidate(): Observable<CartDisplayItem[]> {
    const current = this.items();
    if (current.length === 0) {
      this.displayItems.set([]);
      this.validating.set(false);
      return of([]);
    }

    this.validating.set(true);
    const requests = current.map((item) =>
      this.api.get(item.productId).pipe(
        map((product) => this.buildDisplayItem(item, product)),
        catchError(() => of(this.buildDisplayItem(item, null, 'network-error'))),
      ),
    );

    return forkJoin(requests).pipe(
      map((displayItems) => {
        this.displayItems.set(displayItems);
        this.validating.set(false);
        return displayItems;
      }),
    );
  }

  private buildDisplayItem(
    item: CartItem,
    product: Product | null,
    forcedState?: CartLineState,
  ): CartDisplayItem {
    if (forcedState === 'network-error') {
      return this.baseDisplayItem(item, {
        productName: 'Producto pendiente de confirmar',
        state: 'network-error',
        warning: 'No fue posible comprobar este producto. Conserva la línea sin avanzar.',
      });
    }
    if (!product) {
      return this.baseDisplayItem(item, {
        productName: 'Producto no encontrado',
        state: 'missing-product',
        warning: 'Este producto ya no está disponible.',
      });
    }
    if (product.status !== 'active') {
      return this.baseDisplayItem(item, {
        productName: product.nombre,
        state: 'inactive-product',
        unitPrice: toNumber(product.precio),
        imageUrl: this.primaryImage(product),
        warning: 'Este producto fue desactivado y no puede continuar al carrito.',
      });
    }

    const variant = (product.variants ?? []).find((candidate) => candidate.id === item.variantId);
    if (!variant) {
      return this.baseDisplayItem(item, {
        productName: product.nombre,
        state: 'missing-product',
        unitPrice: toNumber(product.precio),
        imageUrl: this.primaryImage(product),
        warning: 'La variante ya no existe o no pertenece a este producto.',
      });
    }
    if (!variant.is_active) {
      return this.baseDisplayItem(item, {
        productName: product.nombre,
        size: variant.talla,
        color: variant.color,
        state: 'inactive-variant',
        unitPrice: toNumber(product.precio),
        imageUrl: this.primaryImage(product),
        warning: 'Esta variante fue desactivada.',
      });
    }

    const inventories = (variant.inventories ?? []).filter((inventory) => inventory.is_active);
    if (inventories.length === 0) {
      return this.baseDisplayItem(item, {
        productName: product.nombre,
        size: variant.talla,
        color: variant.color,
        state: 'unconfigured',
        unitPrice: toNumber(product.precio),
        imageUrl: this.primaryImage(product),
        availableStock: null,
        warning: 'La disponibilidad de esta variante está pendiente de configurar.',
      });
    }
    let stock = 0;
    for (const inventory of inventories) {
      if (!Number.isSafeInteger(inventory.stock) || inventory.stock < 0) {
        return this.baseDisplayItem(item, {
          productName: product.nombre,
          size: variant.talla,
          color: variant.color,
          state: 'inconsistent',
          unitPrice: toNumber(product.precio),
          imageUrl: this.primaryImage(product),
          availableStock: null,
          warning: 'Los datos de inventario son inconsistentes.',
        });
      }
      stock += inventory.stock;
    }
    if (!Number.isSafeInteger(stock)) {
      return this.baseDisplayItem(item, {
        productName: product.nombre,
        state: 'inconsistent',
        unitPrice: toNumber(product.precio),
        imageUrl: this.primaryImage(product),
        availableStock: null,
        warning: 'Los datos de inventario son inconsistentes.',
      });
    }
    const state: CartLineState = stock > 0 ? 'available' : 'out-of-stock';
    return this.baseDisplayItem(item, {
      productName: product.nombre,
      size: variant.talla,
      color: variant.color,
      state,
      unitPrice: toNumber(product.precio),
      imageUrl: this.primaryImage(product),
      availableStock: stock,
      warning:
        state === 'available' && item.quantity > stock
          ? `La existencia actual es ${stock}. Ajusta la cantidad antes de continuar.`
          : state === 'out-of-stock'
            ? 'Esta variante está agotada.'
            : '',
    });
  }

  private baseDisplayItem(item: CartItem, partial: Partial<CartDisplayItem>): CartDisplayItem {
    return {
      productId: item.productId,
      variantId: item.variantId,
      productName: partial.productName ?? 'Producto',
      size: partial.size ?? null,
      color: partial.color ?? null,
      imageUrl: partial.imageUrl ?? null,
      unitPrice: partial.unitPrice ?? 0,
      quantity: item.quantity,
      availableStock: partial.availableStock ?? null,
      state: partial.state ?? 'network-error',
      warning: partial.warning ?? '',
    };
  }

  private primaryImage(product: Product): string | null {
    const image = [...(product.images ?? [])].sort(
      (a, b) =>
        Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order || a.id - b.id,
    )[0];
    return image ? optimizedCloudinaryUrl(image.secure_url, 700) : null;
  }

  private restore(): CartItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        this.storageWarning.set('El carrito guardado estaba dañado y fue restablecido.');
        return [];
      }
      const seen = new Set<string>();
      const result: CartItem[] = [];
      for (const value of parsed) {
        if (typeof value !== 'object' || value === null) continue;
        const candidate = value as Partial<CartItem>;
        if (
          !Number.isInteger(candidate.productId) ||
          !Number.isInteger(candidate.variantId) ||
          !Number.isInteger(candidate.quantity) ||
          (candidate.productId ?? 0) < 1 ||
          (candidate.variantId ?? 0) < 1 ||
          (candidate.quantity ?? 0) < 1 ||
          (candidate.quantity ?? 0) > MAX_QUANTITY
        ) {
          continue;
        }
        const key = `${candidate.productId}:${candidate.variantId}`;
        if (!seen.has(key)) {
          seen.add(key);
          result.push({
            productId: candidate.productId!,
            variantId: candidate.variantId!,
            quantity: candidate.quantity!,
          });
        }
      }
      if (result.length !== parsed.length) {
        this.storageWarning.set(
          'Algunos datos locales del carrito eran inválidos y fueron omitidos.',
        );
      }
      return result;
    } catch {
      this.storageWarning.set('No fue posible recuperar el carrito guardado.');
      return [];
    }
  }

  private persist(items: CartItem[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      this.storageWarning.set('El navegador no permitió guardar el carrito.');
    }
  }
}
