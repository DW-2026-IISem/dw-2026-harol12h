import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-storefront-footer',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './storefront-footer.html',
  styleUrl: './storefront-footer.css',
  host: { class: 'block' },
})
export class StorefrontFooter {
  readonly year = new Date().getFullYear();
}
