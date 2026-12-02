import { Component, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-storefront-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './storefront-header.html',
  styleUrl: './storefront-header.css',
  host: { class: 'block' },
})
export class StorefrontHeader {
  readonly menuOpen = signal(false);

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }
}
