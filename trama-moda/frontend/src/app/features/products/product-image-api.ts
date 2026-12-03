import { HttpClient, HttpEvent } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ProductImage } from '../../core/models/product.model';

@Injectable({ providedIn: 'root' })
export class ProductImageApi {
  private readonly http = inject(HttpClient);

  listPublic(productId: number): Observable<ProductImage[]> {
    return this.http
      .get<{ images: ProductImage[] }>(`${environment.apiUrl}/productos/${productId}/imagenes`)
      .pipe(map((response) => response.images));
  }

  listAdmin(productId: number): Observable<ProductImage[]> {
    return this.http
      .get<{ images: ProductImage[] }>(
        `${environment.apiUrl}/productos/${productId}/imagenes/admin`,
      )
      .pipe(map((response) => response.images));
  }

  upload(productId: number, file: File, altText: string | null): Observable<HttpEvent<{ image: ProductImage }>> {
    const formData = new FormData();
    formData.append('image', file);
    if (altText !== null) formData.append('alt_text', altText);
    return this.http.post<{ image: ProductImage }>(
      `${environment.apiUrl}/productos/${productId}/imagenes`,
      formData,
      { observe: 'events', reportProgress: true },
    );
  }

  setPrimary(productId: number, imageId: number): Observable<ProductImage[]> {
    return this.http
      .patch<{ images: ProductImage[] }>(
        `${environment.apiUrl}/productos/${productId}/imagenes/${imageId}/principal`,
        {},
      )
      .pipe(map((response) => response.images));
  }

  updateOrder(productId: number, order: number[]): Observable<ProductImage[]> {
    return this.http
      .patch<{ images: ProductImage[] }>(
        `${environment.apiUrl}/productos/${productId}/imagenes/orden`,
        { order },
      )
      .pipe(map((response) => response.images));
  }

  updateAltText(productId: number, imageId: number, altText: string | null): Observable<ProductImage> {
    return this.http
      .patch<{ image: ProductImage }>(
        `${environment.apiUrl}/productos/${productId}/imagenes/${imageId}`,
        { alt_text: altText },
      )
      .pipe(map((response) => response.image));
  }

  remove(productId: number, imageId: number): Observable<void> {
    return this.http.delete<void>(
      `${environment.apiUrl}/productos/${productId}/imagenes/${imageId}`,
    );
  }
}
