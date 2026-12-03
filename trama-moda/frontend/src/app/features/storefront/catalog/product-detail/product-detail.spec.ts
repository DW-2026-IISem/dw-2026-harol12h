import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { Product, ProductImage } from '../../../../core/models/product.model';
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

function activeProduct(productImages: ProductImage[] = images): Product {
  return {
    id: 12,
    nombre: 'Camisa',
    precio: 50000,
    stock: 3,
    category_id: null,
    supplier_id: null,
    status: 'active',
    images: productImages,
  };
}

describe('ProductDetail image carousel', () => {
  let fixture: ComponentFixture<ProductDetail>;
  let component: ProductDetail;

  async function createComponent(product = activeProduct()): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ProductDetail],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '12' } } } },
        { provide: StorefrontApi, useValue: { get: vi.fn(() => of(product)) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ProductDetail);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('shows the empty-image placeholder when a product has no images', async () => {
    await createComponent(activeProduct([]));
    expect(fixture.nativeElement.querySelector('.detail-gallery')).toBeNull();
    expect(fixture.nativeElement.querySelector('.detail-image')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.detail-copy h1').textContent).toContain('Camisa');
  });

  it('hides arrows for one image and keeps the selected index unchanged', async () => {
    await createComponent(activeProduct([images[0]]));
    expect(fixture.nativeElement.querySelectorAll('.detail-thumbnails button')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.gallery-arrow')).toBeNull();

    component.navigateImages(1);
    expect(component.selectedIndex()).toBe(0);
  });

  it('orders images, wraps arrow navigation, and synchronizes the thumbnail and counter', async () => {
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

  it('supports keyboard and horizontal swipe navigation without treating vertical movement as a swipe', async () => {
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
});
