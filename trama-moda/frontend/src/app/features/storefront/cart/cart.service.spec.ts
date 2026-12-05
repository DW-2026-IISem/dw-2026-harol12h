import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StorefrontApi } from '../services/storefront-api';
import { CartService } from './cart.service';

const product = {
  id: 7,
  nombre: 'Camisa',
  descripcion: null,
  precio: 150000,
  stock: 99,
  category_id: null,
  supplier_id: null,
  status: 'active',
  images: [],
  variants: [
    {
      id: 21,
      nombre: 'Camisa',
      descripcion: null,
      product_id: 7,
      talla: 'M',
      color: 'Negro',
      sku: 'SKU-21',
      is_active: true,
      inventories: [{ branchId: 1, stock: 3, is_active: true }],
    },
  ],
};

describe('CartService', () => {
  let cart: CartService;
  let api: { get: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    api = { get: vi.fn(() => of(product)) };
    TestBed.configureTestingModule({
      providers: [CartService, { provide: StorefrontApi, useValue: api }],
    });
    cart = TestBed.inject(CartService);
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('starts empty and adds or merges a real variant', () => {
    expect(cart.itemCount()).toBe(0);
    expect(cart.add(7, 21, 1, 3).ok).toBe(true);
    expect(cart.add(7, 21, 1, 3).ok).toBe(true);
    expect(cart.items()).toEqual([{ productId: 7, variantId: 21, quantity: 2 }]);
  });

  it('rejects invalid quantities, stock limits and duplicate excess units', () => {
    expect(cart.add(7, 21, 0, 3).ok).toBe(false);
    expect(cart.add(7, 21, 4, 3).ok).toBe(false);
    cart.add(7, 21, 2, 3);
    expect(cart.add(7, 21, 2, 3).ok).toBe(false);
  });

  it('persists, restores and removes variants', () => {
    cart.add(7, 21, 2, 3);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [CartService, { provide: StorefrontApi, useValue: api }],
    });
    const restored = TestBed.inject(CartService);
    expect(restored.items()).toEqual([{ productId: 7, variantId: 21, quantity: 2 }]);
    restored.remove(7, 21);
    expect(restored.items()).toEqual([]);
  });

  it('restores only valid unique quantities and handles corrupted JSON', () => {
    localStorage.setItem(
      'tramamoda.cart.v1',
      JSON.stringify([
        { productId: 7, variantId: 21, quantity: 1 },
        { productId: 7, variantId: 21, quantity: 2 },
        { productId: 7, variantId: 22, quantity: 0 },
      ]),
    );
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [CartService, { provide: StorefrontApi, useValue: api }],
    });
    const restored = TestBed.inject(CartService);
    expect(restored.items()).toEqual([{ productId: 7, variantId: 21, quantity: 1 }]);
    expect(restored.storageWarning()).not.toBe('');

    localStorage.setItem('tramamoda.cart.v1', '{broken');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [CartService, { provide: StorefrontApi, useValue: api }],
    });
    expect(TestBed.inject(CartService).items()).toEqual([]);
  });

  it('revalidates price and availability from the public product contract', () => {
    cart.add(7, 21, 2, 3);
    cart.revalidate().subscribe();
    expect(cart.displayItems()[0]).toMatchObject({
      productId: 7,
      variantId: 21,
      productName: 'Camisa',
      size: 'M',
      color: 'Negro',
      unitPrice: 150000,
      quantity: 2,
      availableStock: 3,
      state: 'available',
    });
  });

  it('prevents quantity updates above current stock', () => {
    cart.add(7, 21, 1, 3);
    cart.revalidate().subscribe();
    expect(cart.setQuantity(7, 21, 4)).toContain('Solo quedan');
    expect(cart.items()[0].quantity).toBe(1);
  });
});
