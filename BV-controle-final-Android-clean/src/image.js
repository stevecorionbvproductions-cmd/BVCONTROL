import { createId } from './state.js';
import { clamp } from './utils.js';

export async function pageFromFile(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('Le fichier n’est pas une image');
  if ('createImageBitmap' in globalThis) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const page = await pageFromDrawable(bitmap);
      bitmap.close?.();
      return page;
    } catch (error) {
      console.warn('ImageBitmap indisponible, décodage standard utilisé.', error);
    }
  }
  return pageFromDrawable(await blobToImage(file));
}

export async function pageFromDrawable(drawable, cropRect = null, options = {}) {
  const sourceWidth = drawable.naturalWidth || drawable.videoWidth || drawable.width;
  const sourceHeight = drawable.naturalHeight || drawable.videoHeight || drawable.height;
  if (!sourceWidth || !sourceHeight) throw new Error('Dimensions de l’image invalides');

  const source = cropRect
    ? normalizeCropRect(cropRect, sourceWidth, sourceHeight)
    : { x: 0, y: 0, width: sourceWidth, height: sourceHeight };

  const maxSide = options.maxSide || 3200;
  const quality = options.quality ?? 0.95;
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(drawable, source.x, source.y, source.width, source.height, 0, 0, width, height);

  const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  return createPage(blob, width, height);
}

export function createPage(blob, width, height, id = createId()) {
  return { id, blob, width, height, url: URL.createObjectURL(blob) };
}

export function ensurePageUrl(page) {
  if (!page.url) page.url = URL.createObjectURL(page.blob);
  return page.url;
}

export function revokePageUrl(page) {
  if (page?.url) {
    URL.revokeObjectURL(page.url);
    delete page.url;
  }
}

export function stripPageUrl(page) {
  const { url, ...stored } = page;
  return stored;
}

export function blobToImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = error => {
      URL.revokeObjectURL(url);
      reject(error);
    };
    image.src = url;
  });
}

function normalizeCropRect(rect, maxWidth, maxHeight) {
  const x = clamp(Math.round(rect.x), 0, maxWidth - 1);
  const y = clamp(Math.round(rect.y), 0, maxHeight - 1);
  const width = clamp(Math.round(rect.width), 1, maxWidth - x);
  const height = clamp(Math.round(rect.height), 1, maxHeight - y);
  return { x, y, width, height };
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Conversion de l’image impossible')), type, quality);
  });
}
