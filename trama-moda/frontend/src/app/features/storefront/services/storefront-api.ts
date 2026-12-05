import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ProductApi } from '../../products/product-api';
import { Product } from '../../../core/models/product.model';
import { Category } from '../../../core/models/category.model';
import { Collection } from '../../../core/models/collection.model';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { inject } from '@angular/core';
import { environment } from '../../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class StorefrontApi {
  private readonly http = inject(HttpClient);
  private readonly productApi = inject(ProductApi);

  list(): Observable<Product[]> {
    return this.productApi.list();
  }

  get(id: number): Observable<Product> {
    return this.productApi.get(id);
  }

  categories(): Observable<Category[]> {
    return this.http
      .get<{ categories: Category[] }>(`${environment.apiUrl}/categorias`)
      .pipe(map((response) => response.categories));
  }

  collections(): Observable<Collection[]> {
    return this.http
      .get<{ collections: Collection[] }>(`${environment.apiUrl}/colecciones`)
      .pipe(map((response) => response.collections));
  }

  bestSellers(): Observable<Product[]> {
    return this.http
      .get<{ products: Product[] }>(`${environment.apiUrl}/storefront/mas-vendidos`)
      .pipe(map((response) => response.products));
  }
}
