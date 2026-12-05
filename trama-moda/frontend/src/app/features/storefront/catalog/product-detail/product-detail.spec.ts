import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Product, ProductImage } from '../../../../core/models/product.model';
import { ProductVariant } from '../../../../core/models/variant.model';
import { StorefrontApi } from '../../services/storefront-api';
import { ProductDetail } from './product-detail';

const images: ProductImage[] = [
  {
    id: 3,
    product_id: 12,
    secure_url: 'https://example.test/third.jpg',
    alt_text: 'Tercera',
    sort_order: 2,
    is_primary: false,
  },
  {
    id: 8,
    product_id: 12,
    secure_url: 'https://example.test/primary.jpg',
    alt_text: 'Principal',
    sort_order: 5,
    is_primary: true,
  },
  {
    id: 1,
    product_id: 12,
    secure_url: 'https://example.test/second.jpg',
    alt_text: 'Segunda',
    sort_order: 1,
    is_primary: false,
  },
];

function inventory(stock: number, is_active = true, branchId = 1) {
  return { branchId, stock, is_active };
}

function variant(
  id: number,
  talla: string | null,
  color: string | null,
  inventories: ProductVariant['inventories'] = [],
  is_active = true,
): ProductVariant {
  return {
    id,
    nombre: `Variante ${id}`,
    descripcion: null,
    product_id: 12,
    talla,
    color,
    sku: `SKU-${id}`,
    is_active,
    inventories,
  };
}

function activeProduct(
  productImages: ProductImage[] = images,
  variants: ProductVariant[] = [],
): Product {
  return {
    id: 12,
    nombre: 'Camisa',
    precio: 50000,
    stock: 999,
    category_id: null,
    supplier_id: null,
    status: 'active',
    images: productImages,
    variants,
  };
}

describe('ProductDetail', () => {
  let fixture: ComponentFixture<ProductDetail>;
  let component: ProductDetail;
  let api: { get: ReturnType<typeof vi.fn> };

  async function createComponent(product = activeProduct()): Promise<void> {
    api = { get: vi.fn(() => of(product)) };
    await TestBed.configureTestingModule({
      imports: [ProductDetail],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '12' } } } },
        { provide: StorefrontApi, useValue: api },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ProductDetail);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('shows the empty-image placeholder when a product has no images and preserves its price', async () => {
    await createComponent(activeProduct([]));
    expect(fixture.nativeElement.querySelector('.detail-gallery')).toBeNull();
    expect(fixture.nativeElement.querySelector('.detail-image')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.detail-copy h1').textContent).toContain('Camisa');
    expect(fixture.nativeElement.querySelector('.detail-price').textContent).toContain('50,000');
  });

  it('keeps the existing carousel and hides arrows for one image', async () => {
    await createComponent(activeProduct([images[0]]));
    expect(fixture.nativeElement.querySelectorAll('.detail-thumbnails button')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.gallery-arrow')).toBeNull();
    component.navigateImages(1);
    expect(component.selectedIndex()).toBe(0);
  });

  it('selects a single real variant and exposes its talla, color, and availability', async () => {
    await createComponent(
      activeProduct(images, [variant(21, 'xs', 'azul marino', [inventory(4)])]),
    );

    expect(component.sizeOptions().map((option) => option.label)).toEqual(['XS']);
    expect(component.colorOptions().map((option) => option.label)).toEqual(['Azul marino']);
    expect(component.colorSwatch('azul eléctrico')).toBeNull();
    expect(component.selectedVariant()?.id).toBe(21);
    expect(component.selectionMessage()).toContain('4 unidades');
    const sizeButton = fixture.nativeElement.querySelector('.size-option');
    expect(sizeButton.tagName).toBe('BUTTON');
    expect(sizeButton.getAttribute('aria-pressed')).toBe('true');
    sizeButton.focus();
    expect(document.activeElement).toBe(sizeButton);
  });

  it('orders images, wraps navigation, and synchronizes the thumbnail and counter', async () => {
    await createComponent();
    expect(component.orderedImages().map((image) => image.id)).toEqual([8, 1, 3]);
    expect(fixture.nativeElement.querySelector('.gallery-position').textContent).toContain('1 / 3');

    fixture.nativeElement.querySelector('.gallery-previous').click();
    fixture.detectChanges();
    expect(component.selectedImage()?.id).toBe(3);
    expect(fixture.nativeElement.querySelector('.gallery-position').textContent).toContain('3 / 3');

    fixture.nativeElement.querySelectorAll('.detail-thumbnails button')[1].click();
    fixture.detectChanges();
    expect(component.selectedImage()?.id).toBe(1);
    expect(
      fixture.nativeElement
        .querySelectorAll('.detail-thumbnails button')[1]
        .getAttribute('aria-pressed'),
    ).toBe('true');

    fixture.nativeElement.querySelector('.gallery-next').click();
    expect(component.selectedImage()?.id).toBe(3);
    fixture.nativeElement.querySelector('.gallery-next').click();
    expect(component.selectedImage()?.id).toBe(8);
  });

  it('renders all eight product images in the administrative order', async () => {
    const eightImages = Array.from({ length: 8 }, (_, index) => ({
      ...images[index % images.length],
      id: index + 1,
      sort_order: index,
      is_primary: index === 0,
    }));
    await createComponent(activeProduct(eightImages));

    expect(component.orderedImages()).toHaveLength(8);
    expect(fixture.nativeElement.querySelectorAll('.detail-thumbnails button')).toHaveLength(8);
    component.navigateImages(-1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.gallery-position').textContent).toContain('8 / 8');
  });

  it('supports keyboard and horizontal swipe without treating vertical movement as a swipe', async () => {
    await createComponent();
    const gallery: HTMLElement = fixture.nativeElement.querySelector('.detail-gallery');
    gallery.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(component.selectedImage()?.id).toBe(1);

    const target = fixture.nativeElement.querySelector('.detail-main-image');
    component.onGalleryPointerDown({
      target,
      clientX: 140,
      clientY: 100,
      pointerId: 7,
    } as PointerEvent);
    component.onGalleryPointerUp({
      target,
      clientX: 70,
      clientY: 108,
      pointerId: 7,
    } as PointerEvent);
    expect(component.selectedImage()?.id).toBe(3);

    component.onGalleryPointerDown({
      target,
      clientX: 100,
      clientY: 100,
      pointerId: 8,
    } as PointerEvent);
    component.onGalleryPointerUp({
      target,
      clientX: 96,
      clientY: 180,
      pointerId: 8,
    } as PointerEvent);
    expect(component.selectedImage()?.id).toBe(3);
  });

  it('normalizes and deduplicates options, chooses a real available variant, and updates SKU without another request', async () => {
    await createComponent(
      activeProduct(images, [
        variant(1, '  s ', ' NEGRO ', [
          inventory(2, true, 1),
          inventory(5, true, 2),
          inventory(100, false, 3),
        ]),
        variant(2, 'S', 'Blanco', [inventory(9)]),
        variant(3, ' M ', 'Negro', [inventory(0)]),
        variant(4, 'M', 'Blanco'),
        variant(5, 'XL', 'Rojo', [inventory(50)], false),
      ]),
    );

    expect(component.sizeOptions().map((option) => option.label)).toEqual(['S', 'M']);
    expect(component.colorOptions().map((option) => option.label)).toEqual(['Negro', 'Blanco']);
    expect(fixture.nativeElement.querySelectorAll('.size-option')).toHaveLength(2);
    expect(component.selectedVariant()?.id).toBe(1);
    expect(component.availability()).toEqual({ state: 'available', units: 7 });
    expect(fixture.nativeElement.querySelector('.variant-availability').textContent).toContain(
      '7 unidades',
    );

    fixture.nativeElement.querySelector('[data-size-key="m"]').click();
    fixture.detectChanges();
    expect(component.selectedVariant()?.id).toBe(3);
    expect(component.selectionState()).toBe('out-of-stock');
    expect(fixture.nativeElement.querySelector('.selected-variant').textContent).toContain('SKU-3');

    fixture.nativeElement.querySelector('[data-color-key="blanco"]').click();
    fixture.detectChanges();
    expect(component.selectedVariant()?.id).toBe(4);
    expect(component.selectionState()).toBe('unconfigured');
    expect(fixture.nativeElement.querySelector('.selected-variant').textContent).toContain('SKU-4');
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('.detail-price').textContent).toContain('50,000');
  });

  it('identifies an unregistered size/color combination and lets the user correct it', async () => {
    await createComponent(
      activeProduct(images, [
        variant(1, 'S', 'Negro', [inventory(2)]),
        variant(2, 'M', 'Blanco', [inventory(3)]),
      ]),
    );
    expect(component.selectedVariant()?.id).toBe(1);

    fixture.nativeElement.querySelector('[data-size-key="m"]').click();
    fixture.detectChanges();
    expect(component.selectedVariant()).toBeNull();
    expect(component.selectionState()).toBe('missing-combination');
    expect(fixture.nativeElement.querySelector('.variant-availability').textContent).toContain(
      'no está disponible en el catálogo',
    );
    expect(fixture.nativeElement.querySelector('[data-size-key="m"]').classList).toContain(
      'selected',
    );
    expect(fixture.nativeElement.querySelector('[data-size-key="m"]').classList).toContain(
      'incompatible',
    );

    fixture.nativeElement.querySelector('[data-color-key="blanco"]').click();
    fixture.detectChanges();
    expect(component.selectedVariant()?.id).toBe(2);
    expect(component.selectionState()).toBe('available');
  });

  it('does not choose arbitrarily between duplicate normalized combinations', async () => {
    await createComponent(
      activeProduct(images, [
        variant(1, ' M ', 'Azul   Marino', [inventory(3)]),
        variant(2, 'm', 'azul marino', [inventory(4)]),
      ]),
    );

    expect(component.selectedVariant()).toBeNull();
    expect(component.duplicateCombinations()).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'variantes duplicadas',
    );
    fixture.nativeElement.querySelector('[data-size-key="m"]').click();
    fixture.nativeElement.querySelector('[data-color-key="azul marino"]').click();
    expect(component.selectionState()).toBe('duplicate-combination');
    expect(component.selectedVariant()).toBeNull();
  });

  it('distinguishes no inventory from zero stock and ignores inactive inventory rows', async () => {
    await createComponent(
      activeProduct(images, [
        variant(1, 'S', 'Negro', [inventory(0), inventory(0, true, 2)]),
        variant(2, 'M', 'Negro', [inventory(500, false)]),
        variant(3, 'L', 'Negro', []),
      ]),
    );
    expect(component.selectedVariant()?.id).toBe(1);
    expect(component.selectionState()).toBe('out-of-stock');

    component.selectSize('m');
    expect(component.selectionState()).toBe('unconfigured');
    expect(component.availability()).toEqual({ state: 'unconfigured', units: null });
    component.selectSize('l');
    expect(component.selectionState()).toBe('unconfigured');
  });

  it('reports invalid negative inventory instead of presenting it as zero stock', async () => {
    await createComponent(activeProduct(images, [variant(1, 'S', 'Negro', [inventory(-1)])]));
    expect(component.selectionState()).toBe('inconsistent');
    expect(component.selectionMessage()).toContain('inconsistentes');
    expect(component.availability()).toEqual({ state: 'inconsistent', units: null });
  });

  it('does not infer missing size or color from a variant name or description', async () => {
    await createComponent(
      activeProduct(images, [
        { ...variant(1, null, 'Negro', [inventory(2)]), nombre: 'Talla XL color negro' },
        { ...variant(2, 'M', null, [inventory(2)]), nombre: 'M Negro' },
      ]),
    );

    expect(component.sizeOptions().map((option) => option.label)).toEqual(['M']);
    expect(component.colorOptions().map((option) => option.label)).toEqual(['Negro']);
    expect(component.hasCompleteCombinations()).toBe(false);
    expect(component.selectedVariant()).toBeNull();
    expect(component.selectionMessage()).toContain('No hay combinaciones');
    expect(fixture.nativeElement.querySelector('.selector-note').textContent).toContain(
      'sin talla o color completos',
    );
  });

  it('renders an explicit state when no active variants are returned', async () => {
    await createComponent(activeProduct(images, [variant(1, 'S', 'Negro', [], false)]));
    expect(component.activeVariants()).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('.variant-option')).toBeNull();
    expect(fixture.nativeElement.querySelector('.variant-selectors').textContent).toContain(
      'no tiene variantes activas',
    );
  });
});
