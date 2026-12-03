export function optimizedCloudinaryUrl(originalUrl: string, width: number): string {
  try {
    const url = new URL(originalUrl);
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'res.cloudinary.com' ||
      !Number.isInteger(width) ||
      width < 1
    ) {
      return originalUrl;
    }

    const uploadSegment = '/image/upload/';
    const uploadIndex = url.pathname.indexOf(uploadSegment);
    if (uploadIndex < 0) return originalUrl;

    const insertionPoint = uploadIndex + uploadSegment.length;
    url.pathname = `${url.pathname.slice(0, insertionPoint)}f_auto,q_auto,w_${width},c_limit/${url.pathname.slice(insertionPoint)}`;
    return url.toString();
  } catch {
    return originalUrl;
  }
}
