import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Product } from '../../../core/models/product.model';
import { StorefrontApi } from '../services/storefront-api';
import { Home } from './home';

function product(id: number, featured = false, categoryId: number | null = 1): Product {
  return {
    id,
    nombre: `Prenda ${id}`,
    descripcion: null,
    precio: 50000 + id,
    stock: 10,
    category_id: categoryId,
    supplier_id: null,
    status: 'active',
    is_featured: featured,
    images: [
      {
        id,
        product_id: id,
        secure_url: `https://example.test/product-${id}.jpg`,
        alt_text: `Prenda ${id}`,
        sort_order: 0,
        is_primary: true,
      },
    ],
  };
}

describe('StorefrontHome', () => {
  let fixture: ComponentFixture<Home>;

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('renders real categories, featured products and fallback catalog ranking honestly', async () => {
    const products = [product(1, true, 1), product(2, false, 1), product(3, false, 2)];
    const api = {
      list: vi.fn(() => of(products)),
      categories: vi.fn(() =>
        of([
          { id: 1, name: 'Polos', is_active: true },
          { id: 2, name: 'Camisas', is_active: true },
        ]),
      ),
      collections: vi.fn(() => of([])),
      bestSellers: vi.fn(() => of([])),
    };

    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([]), { provide: StorefrontApi, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Alegría navideña');
    expect(fixture.nativeElement.querySelectorAll('.category-card')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('.special-name').textContent).toContain('Prenda 1');
    expect(fixture.nativeElement.querySelector('.discover-more .eyebrow').textContent).toContain(
      'Selección del catálogo',
    );
    expect(fixture.nativeElement.querySelectorAll('.discover-more .product-card').length).toBe(3);
  });

  it('links a real collection and preserves a general catalog CTA when absent', async () => {
    const api = {
      list: vi.fn(() => of([product(1, true)])),
      categories: vi.fn(() => of([])),
      collections: vi.fn(() =>
        of([
          { id: 7, nombre: 'Alegría navideña', is_active: true },
          { id: 9, nombre: 'Elegancia de otoño', is_active: true },
        ]),
      ),
      bestSellers: vi.fn(() => of([])),
    };

    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([]), { provide: StorefrontApi, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.collectionId('Alegría navideña')).toBe(7);
    expect(fixture.componentInstance.collectionId('Belleza cautivadora')).toBeNull();
  });
});
