import { Money, Status, Timestamps } from './api.model';
import { ProductVariant } from './variant.model';

export interface ProductImage {
  id: number;
  product_id: number;
  secure_url: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
}

/** Producto según el modelo Product de Sequelize. */
export interface Product extends Timestamps {
  id: number;
  nombre: string;
  descripcion?: string | null;
  precio: Money;
  stock: number;
  category_id: number | null;
  supplier_id: number | null;
  commercial_gender?: 'hombre' | 'mujer' | 'unisex' | null;
  is_featured?: boolean;
  collection_ids?: number[];
  collections?: Array<{ id: number; nombre: string; is_active: boolean }>;
  images?: ProductImage[];
  variants?: ProductVariant[];
  status: Status;
}

export interface ProductPayload {
  nombre: string;
  descripcion?: string | null;
  precio: number;
  stock: number;
  category_id?: number | null;
  supplier_id?: number | null;
  commercial_gender?: 'hombre' | 'mujer' | 'unisex' | null;
  is_featured?: boolean;
  collection_ids?: number[];
  status?: Status;
}
