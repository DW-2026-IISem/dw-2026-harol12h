import { Timestamps } from './api.model';
import type { Inventory } from './inventory.model';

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

export type VariantInventory = Pick<Inventory, 'branchId' | 'stock' | 'is_active'>;

export type ProductVariant = Pick<
  Variant,
  'id' | 'nombre' | 'descripcion' | 'product_id' | 'talla' | 'color' | 'sku' | 'is_active'
> & {
  inventories?: VariantInventory[];
};
