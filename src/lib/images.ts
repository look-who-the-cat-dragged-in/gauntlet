/**
 * Prepares a photo for upload: applies EXIF orientation, strips metadata
 * (including GPS location), caps the long edge and re-encodes as JPEG.
 * Also produces a small thumbnail for galleries.
 */
export interface PreparedImage {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

export async function prepareImage(file: File, maxEdge = 3600, thumbEdge = 720): Promise<PreparedImage> {
  const bitmap = await loadBitmap(file);
  try {
    const full = await encode(bitmap, maxEdge, 0.9);
    const thumb = await encode(bitmap, thumbEdge, 0.82);
    return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    if ('close' in bitmap) (bitmap as ImageBitmap).close();
  }
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* fall back below (e.g. older Safari) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function encode(src: ImageBitmap | HTMLImageElement, maxEdge: number, quality: number) {
  const w0 = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const h0 = 'naturalHeight' in src ? src.naturalHeight : src.height;
  const k = Math.min(1, maxEdge / Math.max(w0, h0));
  const width = Math.max(1, Math.round(w0 * k));
  const height = Math.max(1, Math.round(h0 * k));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), 'image/jpeg', quality),
  );
  return { blob, width, height };
}
