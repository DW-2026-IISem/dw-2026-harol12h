export interface CartItem {
  productId: number;
  variantId: number;
  quantity: number;
}

export type CartLineState =
  | 'loading'
  | 'available'
  | 'out-of-stock'
  | 'unconfigured'
  | 'inconsistent'
  | 'inactive-product'
  | 'inactive-variant'
  | 'missing-product'
  | 'network-error';

export interface CartDisplayItem {
  productId: number;
  variantId: number;
  productName: string;
  size: string | null;
  color: string | null;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  availableStock: number | null;
  state: CartLineState;
  warning: string;
}
