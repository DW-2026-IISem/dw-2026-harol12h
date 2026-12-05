import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StorefrontApi } from '../services/storefront-api';
import { Cart } from './cart';
import { CartService } from './cart.service';

describe('StorefrontCart', () => {
  let fixture: ComponentFixture<Cart>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Cart],
      providers: [
        provideRouter([]),
        CartService,
        { provide: StorefrontApi, useValue: { get: vi.fn(() => of()) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Cart);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('shows the empty cart state and a working catalog link', () => {
    expect(fixture.nativeElement.textContent).toContain('Tu carrito está vacío.');
    expect(fixture.nativeElement.querySelector('.cart-empty a').getAttribute('href')).toBe(
      '/catalogo',
    );
  });
});
