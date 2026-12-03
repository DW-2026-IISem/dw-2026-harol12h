import { describe, expect, it } from 'vitest';

import { optimizedCloudinaryUrl } from './cloudinary-image';

describe('optimizedCloudinaryUrl', () => {
  it('adds safe format, quality, and width transformations to Cloudinary URLs', () => {
    expect(
      optimizedCloudinaryUrl(
        'https://res.cloudinary.com/demo/image/upload/v1/products/shirt.jpg',
        640,
      ),
    ).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_640,c_limit/v1/products/shirt.jpg',
    );
  });

  it('leaves non-Cloudinary or invalid URLs unchanged', () => {
    expect(optimizedCloudinaryUrl('https://example.test/image.jpg', 640)).toBe(
      'https://example.test/image.jpg',
    );
    expect(optimizedCloudinaryUrl('javascript:alert(1)', 640)).toBe('javascript:alert(1)');
  });
});
