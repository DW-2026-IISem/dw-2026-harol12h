import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import {
  Component,
  ElementRef,
  inject,
  Input,
  OnChanges,
  OnDestroy,
  signal,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { FormsModule } from '@angular/forms';

import { Product, ProductImage } from '../../../core/models/product.model';
import { toApiMessage } from '../../../core/utils/api-error';
import { ProductImageApi } from '../product-image-api';
import { optimizedCloudinaryUrl } from '../../../core/utils/cloudinary-image';

export const MAX_PRODUCT_IMAGE_BYTES = 20 * 1024 * 1024;

@Component({
  selector: 'app-product-image-manager',
  standalone: true,
  imports: [ConfirmDialog, FormsModule],
  providers: [ConfirmationService],
  templateUrl: './product-image-manager.html',
  styleUrl: './product-image-manager.css',
})
export class ProductImageManager implements OnChanges, OnDestroy {
  private readonly api = inject(ProductImageApi);
  private readonly confirmations = inject(ConfirmationService);

  @Input() product: Product | null = null;
  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;

  readonly images = signal<ProductImage[]>([]);
  readonly loading = signal(false);
  readonly uploading = signal(false);
  readonly progress = signal(0);
  readonly error = signal('');
  readonly success = signal('');
  readonly previewUrl = signal('');
  selectedFile: File | null = null;
  altText = '';
  private objectUrl: string | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['product'] && this.product) this.load();
  }

  ngOnDestroy(): void {
    this.releasePreviewUrl();
  }

  thumbnailUrl(url: string): string {
    return optimizedCloudinaryUrl(url, 240);
  }

  load(): void {
    if (!this.product) return;
    this.loading.set(true);
    this.error.set('');
    this.api.listAdmin(this.product.id).subscribe({
      next: (images) => {
        this.images.set(images);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(toApiMessage(error));
        this.loading.set(false);
      },
    });
  }

  selectFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (this.uploading()) {
      input.value = '';
      return;
    }
    const file = input.files?.[0] ?? null;
    this.clearSelectionState();
    this.error.set('');
    this.success.set('');
    this.progress.set(0);
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.error.set('Solo se permiten imágenes JPEG, PNG o WebP.');
      input.value = '';
      return;
    }
    if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
      this.error.set('La imagen supera el tamaño máximo de 20 MB.');
      input.value = '';
      return;
    }
    this.selectedFile = file;
    this.objectUrl = URL.createObjectURL(file);
    this.previewUrl.set(this.objectUrl);
  }

  cancelSelection(input: HTMLInputElement): void {
    if (this.uploading()) return;
    this.clearSelectionState();
    input.value = '';
    this.progress.set(0);
    this.error.set('');
    this.success.set('');
    this.altText = '';
  }

  private clearSelectionState(): void {
    this.selectedFile = null;
    this.previewUrl.set('');
    this.releasePreviewUrl();
  }

  private releasePreviewUrl(): void {
    if (!this.objectUrl) return;
    URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }

  upload(): void {
    if (!this.product || !this.selectedFile || this.uploading()) return;
    this.uploading.set(true);
    this.progress.set(0);
    this.error.set('');
    this.success.set('');
    this.api.upload(this.product.id, this.selectedFile, this.altText.trim() || null).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress) {
          this.progress.set(event.total ? Math.round((event.loaded / event.total) * 100) : 0);
        } else if (event.type === HttpEventType.Response) {
          this.uploading.set(false);
          this.progress.set(100);
          this.success.set('Imagen subida correctamente.');
          this.clearSelectionState();
          if (this.fileInput) this.fileInput.nativeElement.value = '';
          this.altText = '';
          this.load();
        }
      },
      error: (error: HttpErrorResponse) => {
        this.uploading.set(false);
        this.error.set(toApiMessage(error));
      },
    });
  }

  setPrimary(image: ProductImage): void {
    if (!this.product) return;
    this.api.setPrimary(this.product.id, image.id).subscribe({
      next: (images) => {
        this.images.set(images);
        this.success.set('Imagen principal actualizada.');
      },
      error: (error: HttpErrorResponse) => this.error.set(toApiMessage(error)),
    });
  }

  move(image: ProductImage, direction: -1 | 1): void {
    if (!this.product) return;
    const current = this.images();
    const index = current.findIndex((item) => item.id === image.id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return;
    const reordered = [...current];
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    this.api
      .updateOrder(
        this.product.id,
        reordered.map((item) => item.id),
      )
      .subscribe({
        next: (images) => this.images.set(images),
        error: (error: HttpErrorResponse) => this.error.set(toApiMessage(error)),
      });
  }

  saveAltText(image: ProductImage, value: string): void {
    if (!this.product) return;
    this.api.updateAltText(this.product.id, image.id, value.trim() || null).subscribe({
      next: (updated) => {
        this.images.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.success.set('Texto alternativo actualizado.');
      },
      error: (error: HttpErrorResponse) => this.error.set(toApiMessage(error)),
    });
  }

  remove(image: ProductImage): void {
    if (!this.product) return;
    this.confirmations.confirm({
      message: '¿Deseas eliminar esta imagen?',
      header: 'Eliminar imagen',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      accept: () => {
        this.api.remove(this.product!.id, image.id).subscribe({
          next: () => {
            this.images.update((items) => items.filter((item) => item.id !== image.id));
            this.success.set('Imagen eliminada correctamente.');
            this.load();
          },
          error: (error: HttpErrorResponse) => this.error.set(toApiMessage(error)),
        });
      },
    });
  }
}
