import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { StorefrontFooter } from './storefront-footer';

describe('StorefrontFooter', () => {
  let fixture: ComponentFixture<StorefrontFooter>;

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('shows the supplied Instagram account and pending payment/legal information', async () => {
    await TestBed.configureTestingModule({
      imports: [StorefrontFooter],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(StorefrontFooter);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.footer-social a').textContent).toContain(
      '@harol_42',
    );
    expect(fixture.nativeElement.querySelector('.footer-payments').textContent).toContain(
      'Información disponible próximamente',
    );
    expect(fixture.nativeElement.textContent).toContain('Términos y condiciones');
    expect(fixture.nativeElement.textContent).toContain('Cambios y devoluciones');
    expect(fixture.nativeElement.textContent).toContain('Política de privacidad');
  });
});
