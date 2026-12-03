import { HttpResponse } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Product, ProductImage } from '../../../core/models/product.model';
import { ProductImageApi } from '../product-image-api';
import { MAX_PRODUCT_IMAGE_BYTES, ProductImageManager } from './product-image-manager';

const product = { id: 7, nombre: 'Camisa' } as Product;
const storedImage: ProductImage = {
  id: 3,
  product_id: 7,
  secure_url: 'https://example.test/kept.jpg',
  alt_text: null,
  sort_order: 0,
  is_primary: true,
};

function fileInput(file: File | null): HTMLInputElement {
  const input = document.createElement('input');
  Object.defineProperty(input, 'files', { configurable: true, value: file ? [file] : [] });
  return input;
}

function imageFile(size: number, name = 'photo.png', type = 'image/png'): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { configurable: true, value: size });
  return file;
}

describe('ProductImageManager selection', () => {
  let manager: ProductImageManager;
  let fixture: ComponentFixture<ProductImageManager>;
  let api: {
    listAdmin: ReturnType<typeof vi.fn>;
    upload: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    setPrimary: ReturnType<typeof vi.fn>;
    updateOrder: ReturnType<typeof vi.fn>;
    updateAltText: ReturnType<typeof vi.fn>;
  };
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let urlDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    urlDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    createObjectURL = vi
      .fn()
      .mockReturnValueOnce('blob:preview-one')
      .mockReturnValueOnce('blob:preview-two');
    revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });

    api = {
      listAdmin: vi.fn(() => of([storedImage])),
      upload: vi.fn(),
      remove: vi.fn(),
      setPrimary: vi.fn(),
      updateOrder: vi.fn(),
      updateAltText: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [ProductImageManager],
      providers: [{ provide: ProductImageApi, useValue: api }],
    });
    fixture = TestBed.createComponent(ProductImageManager);
    manager = fixture.componentInstance;
    manager.product = product;
    manager.load();
  });

  afterEach(() => {
    fixture.destroy();
    if (urlDescriptor) {
      Object.defineProperty(URL, 'createObjectURL', urlDescriptor);
    } else {
      delete (URL as Partial<typeof URL>).createObjectURL;
    }
    delete (URL as Partial<typeof URL>).revokeObjectURL;
    TestBed.resetTestingModule();
  });

  it('accepts a 20 MB image and rejects files above the limit', () => {
    manager.selectFile({
      target: fileInput(imageFile(MAX_PRODUCT_IMAGE_BYTES)),
    } as unknown as Event);
    expect(manager.selectedFile?.size).toBe(20 * 1024 * 1024);
    expect(manager.error()).toBe('');

    manager.selectFile({
      target: fileInput(imageFile(MAX_PRODUCT_IMAGE_BYTES + 1)),
    } as unknown as Event);
    expect(manager.selectedFile).toBeNull();
    expect(manager.error()).toContain('20 MB');
  });

  it('replaces a local selection, preserves alt text, then cancels and revokes previews without deleting stored images', () => {
    manager.altText = 'Descripción conservada';
    const firstInput = fileInput(imageFile(100));
    manager.selectFile({ target: firstInput } as unknown as Event);
    const secondInput = fileInput(imageFile(200, 'replacement.png'));
    manager.selectFile({ target: secondInput } as unknown as Event);

    expect(manager.previewUrl()).toBe('blob:preview-two');
    expect(manager.altText).toBe('Descripción conservada');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview-one');

    manager.cancelSelection(secondInput);
    expect(manager.selectedFile).toBeNull();
    expect(manager.previewUrl()).toBe('');
    expect(secondInput.value).toBe('');
    expect(manager.altText).toBe('');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview-two');
    expect(api.remove).not.toHaveBeenCalled();
    expect(manager.images()).toEqual([storedImage]);
  });

  it('does not upload without a selected file and prevents duplicate upload requests', () => {
    manager.upload();
    expect(api.upload).not.toHaveBeenCalled();

    manager.selectFile({ target: fileInput(imageFile(100)) } as unknown as Event);
    const uploadResponse = new Subject<any>();
    api.upload.mockReturnValue(uploadResponse);
    manager.upload();
    manager.upload();
    expect(api.upload).toHaveBeenCalledTimes(1);

    uploadResponse.next(
      new HttpResponse({
        body: { image: storedImage },
        status: 201,
      }),
    );
    expect(manager.success()).toContain('correctamente');
    expect(manager.selectedFile).toBeNull();
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('rejects unsupported image formats', () => {
    manager.selectFile({
      target: fileInput(imageFile(100, 'photo.gif', 'image/gif')),
    } as unknown as Event);
    expect(manager.selectedFile).toBeNull();
    expect(manager.error()).toContain('JPEG, PNG o WebP');
  });

  it('shows the safe backend message when upload fails', () => {
    manager.selectFile({ target: fileInput(imageFile(100)) } as unknown as Event);
    api.upload.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 503,
            error: { error: 'El servicio de imágenes no está disponible temporalmente.' },
          }),
      ),
    );
    manager.upload();
    expect(manager.uploading()).toBe(false);
    expect(manager.error()).toContain('no está disponible');
  });

  it('does not replace or cancel the selected file while uploading', () => {
    manager.selectFile({ target: fileInput(imageFile(100)) } as unknown as Event);
    const selected = manager.selectedFile;
    const pending = new Subject<any>();
    api.upload.mockReturnValue(pending);
    manager.upload();
    manager.selectFile({ target: fileInput(imageFile(200, 'next.png')) } as unknown as Event);
    manager.cancelSelection(fileInput(null));
    expect(manager.selectedFile).toBe(selected);
    expect(manager.uploading()).toBe(true);
    expect(revokeObjectURL).not.toHaveBeenCalledWith('blob:preview-one');
  });

  it('releases the preview URL when the manager is destroyed', () => {
    manager.selectFile({ target: fileInput(imageFile(100)) } as unknown as Event);
    fixture.destroy();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview-one');
  });
});
