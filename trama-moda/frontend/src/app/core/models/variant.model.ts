import { Timestamps } from './api.model';

/** Variante comercial de un producto. */
export interface Variant extends Timestamps {
  id: number;
  nombre: string;
  descripcion: string | null;
  product_id: number | null;
  is_active: boolean;
  talla?: string | null;
  color?: string | null;
  sku?: string | null;
}

export interface VariantPayload {
  nombre: string;
  descripcion?: string | null;
  product_id?: number | null;
  talla?: string | null;
  color?: string | null;
  sku?: string | null;
}
