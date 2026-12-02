import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ProductApi } from '../../products/product-api';
import { Product } from '../../../core/models/product.model';

@Injectable({ providedIn: 'root' })
export class StorefrontApi {
  constructor(private readonly productApi: ProductApi) {}

  list(): Observable<Product[]> {
    return this.productApi.list();
  }

  get(id: number): Observable<Product> {
    return this.productApi.get(id);
  }
}
