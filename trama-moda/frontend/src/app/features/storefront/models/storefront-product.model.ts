import { Product } from '../../../core/models/product.model';

export interface StorefrontProduct extends Product {
  imageUrl?: string | null;
}
