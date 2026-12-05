import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'app-storefront-information',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="information-page" aria-labelledby="information-title">
      <p class="eyebrow">Información institucional</p>
      <h1 id="information-title">{{ title }}</h1>
      <p class="pending">Esta información oficial está pendiente de publicación.</p>
      <p>
        TramaModa todavía no ha aprobado el texto definitivo de esta sección. Los términos,
        condiciones y procedimientos correspondientes se mostrarán aquí una vez sean proporcionados
        y revisados.
      </p>
      <a routerLink="/catalogo" class="back-link">Volver al catálogo</a>
    </section>
  `,
  styles: `
    :host {
      display: block;
      background: #fff;
    }
    .information-page {
      max-width: 760px;
      min-height: 420px;
      margin: auto;
      padding: 72px 24px 110px;
    }
    .eyebrow {
      margin: 0 0 14px;
      color: #777;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.16em;
    }
    h1 {
      margin: 0;
      font-size: clamp(40px, 7vw, 68px);
      line-height: 1;
      letter-spacing: -0.04em;
    }
    .pending {
      margin: 28px 0 12px;
      border-left: 3px solid #171717;
      padding: 12px 16px;
      background: #f2f2f2;
      font-weight: 700;
    }
    p {
      color: #555;
      line-height: 1.75;
    }
    .back-link {
      display: inline-block;
      margin-top: 18px;
      color: #171717;
      text-decoration: none;
      border-bottom: 1px solid #171717;
    }
  `,
})
export class StorefrontInformation {
  private readonly route = inject(ActivatedRoute);
  readonly title =
    (this.route.snapshot.data['title'] as string | undefined) ?? 'Información de TramaModa';
}
