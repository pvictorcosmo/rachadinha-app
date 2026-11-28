import { PHOTO_MAX_BYTES, PHOTO_SIZE_PX } from '@rachadinha/shared';

/**
 * Cuts the chosen picture into a centered square and shrinks it to PHOTO_SIZE_PX, in the phone itself.
 * A 12 MB camera photo becomes ~20 KB before it leaves the phone. WebP when the browser can, JPEG otherwise.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  const source = await decode(file);
  const side = Math.min(source.width, source.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(PHOTO_SIZE_PX, side);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível preparar a foto neste aparelho.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source.image, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  source.close();

  for (const [type, quality] of [['image/webp', 0.82], ['image/jpeg', 0.85], ['image/jpeg', 0.6]] as const) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    // Old Safari answers PNG when asked for WebP: skip it and try JPEG.
    if (blob && blob.type === type && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new Error('A foto ficou grande demais. Tente outra.');
}

async function decode(file: File): Promise<{ image: CanvasImageSource; width: number; height: number; close: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // Falls back to <img> below (some browsers don't take the options).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { image: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } catch {
    throw new Error('Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
