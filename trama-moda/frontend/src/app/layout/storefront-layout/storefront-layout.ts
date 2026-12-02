import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { StorefrontFooter } from '../storefront-footer/storefront-footer';
import { StorefrontHeader } from '../storefront-header/storefront-header';

@Component({
  selector: 'app-storefront-layout',
  standalone: true,
  imports: [RouterOutlet, StorefrontHeader, StorefrontFooter],
  templateUrl: './storefront-layout.html',
  styleUrl: './storefront-layout.css',
  host: { class: 'block' },
})
export class StorefrontLayout {}
