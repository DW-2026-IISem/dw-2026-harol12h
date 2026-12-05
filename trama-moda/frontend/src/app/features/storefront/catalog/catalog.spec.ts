import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Product } from '../../../core/models/product.model';
import { CategoryApi } from '../../categories/category-api';
import { CollectionApi } from '../../collections/collection-api';
import { StorefrontApi } from '../services/storefront-api';
import { Catalog } from './catalog';

describe('StorefrontCatalog query parameters', () => {
  let fixture: ComponentFixture<Catalog>;

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('reacts to q, genero and categoria route changes and only returns matching active products', async () => {
    const params = new BehaviorSubject(
      convertToParamMap({ q: 'camisa', genero: 'hombre', categoria: '3' }),
    );
    const products: Product[] = [
      {
        id: 1,
        nombre: 'Camisa azul',
        descripcion: 'Camisa de algodón',
        precio: 50000,
        stock: 4,
        category_id: 3,
        supplier_id: null,
        commercial_gender: 'hombre',
        status: 'active',
        is_featured: false,
        images: [],
      },
      {
        id: 2,
        nombre: 'Vestido',
        descripcion: null,
        precio: 90000,
        stock: 2,
        category_id: 3,
        supplier_id: null,
        commercial_gender: 'mujer',
        status: 'active',
        is_featured: false,
        images: [],
      },
    ];

    await TestBed.configureTestingModule({
      imports: [Catalog],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: params.value },
            queryParamMap: params.asObservable(),
          },
        },
        { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
        { provide: StorefrontApi, useValue: { list: vi.fn(() => of(products)) } },
        { provide: CategoryApi, useValue: { list: vi.fn(() => of([])) } },
        { provide: CollectionApi, useValue: { list: vi.fn(() => of([])) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Catalog);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.search()).toBe('camisa');
    expect(fixture.componentInstance.categoryId()).toBe(3);
    expect(fixture.componentInstance.gender()).toBe('hombre');
    expect(fixture.componentInstance.products().map((product) => product.id)).toEqual([1]);

    params.next(convertToParamMap({ q: 'vestido', genero: 'mujer', categoria: '3' }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.search()).toBe('vestido');
    expect(fixture.componentInstance.gender()).toBe('mujer');
    expect(fixture.componentInstance.products().map((product) => product.id)).toEqual([2]);
  });
});
