import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CartService } from './cart.service';

@Component({
  selector: 'app-storefront-cart',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './cart.html',
  styleUrl: './cart.css',
})
export class Cart {
  readonly cart = inject(CartService);

  constructor() {
    this.cart.revalidate().subscribe();
  }

  increase(item: { productId: number; variantId: number; quantity: number }): void {
    this.cart.setQuantity(item.productId, item.variantId, item.quantity + 1);
  }

  decrease(item: { productId: number; variantId: number; quantity: number }): void {
    this.cart.setQuantity(item.productId, item.variantId, item.quantity - 1);
  }

  canContinue(): boolean {
    return (
      this.cart.displayItems().length > 0 &&
      this.cart
        .displayItems()
        .every(
          (item) =>
            item.state === 'available' &&
            item.availableStock !== null &&
            item.quantity <= item.availableStock,
        )
    );
  }
}
