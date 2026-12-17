'use strict';

const { nativeImage } = require('electron');

/**
 * Add a white border so Windows OCR does not clip glyphs at the crop edge.
 * Electron bitmaps are BGRA.
 */
function padImage(image, padding = 20) {
  const size = image.getSize();
  if (!size.width || !size.height) return image;
  const source = image.toBitmap();
  const width = size.width + padding * 2;
  const height = size.height + padding * 2;
  const target = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < size.height; y += 1) {
    source.copy(
      target,
      ((y + padding) * width + padding) * 4,
      y * size.width * 4,
      (y + 1) * size.width * 4
    );
  }
  return nativeImage.createFromBitmap(target, { width, height, scaleFactor: 1 });
}

/** Same padding with a dark border for dark game tooltips; white borders can
 * make Windows OCR treat the whole dark tooltip as one figure and drop edge
 * lines. */
function darkPadImage(image, padding = 20) {
  const size = image.getSize();
  if (!size.width || !size.height) return image;
  const source = image.toBitmap();
  const width = size.width + padding * 2;
  const height = size.height + padding * 2;
  const target = Buffer.alloc(width * height * 4, 255);
  // BGRA opaque dark grey.
  for (let offset = 0; offset < target.length; offset += 4) {
    target[offset] = 16;
    target[offset + 1] = 12;
    target[offset + 2] = 10;
    target[offset + 3] = 255;
  }
  for (let y = 0; y < size.height; y += 1) {
    source.copy(
      target,
      ((y + padding) * width + padding) * 4,
      y * size.width * 4,
      (y + 1) * size.width * 4
    );
  }
  return nativeImage.createFromBitmap(target, { width, height, scaleFactor: 1 });
}

/** Grayscale + inversion + a mild contrast lift. No hard threshold. */
function invertedImage(image, padding = 20) {
  const size = image.getSize();
  if (!size.width || !size.height) return image;
  const source = image.toBitmap();
  const width = size.width + padding * 2;
  const height = size.height + padding * 2;
  const target = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < size.height; y += 1) {
    for (let x = 0; x < size.width; x += 1) {
      const from = (y * size.width + x) * 4;
      const alpha = source[from + 3];
      let value = 255;
      if (alpha > 20) {
        const blue = source[from];
        const green = source[from + 1];
        const red = source[from + 2];
        const luminance = 0.114 * blue + 0.587 * green + 0.299 * red;
        // Dark game background becomes light paper; light glyphs become dark.
        value = 255 - luminance;
        value = Math.max(0, Math.min(255, 128 + (value - 128) * 1.18));
      }
      const to = ((y + padding) * width + padding + x) * 4;
      target[to] = value;
      target[to + 1] = value;
      target[to + 2] = value;
      target[to + 3] = 255;
    }
  }
  return nativeImage.createFromBitmap(target, { width, height, scaleFactor: 1 });
}

/** Bottom portion of a tooltip (modifiers), padded and used as a second OCR
 * source for lines the full-tooltip pass misses near the bottom edge. */
function bottomCropImage(image, { top = 0.42, left = 0.08, right = 0.08 } = {}) {
  const size = image.getSize();
  if (!size.width || !size.height) return image;
  const x = Math.round(size.width * left);
  const y = Math.round(size.height * top);
  const width = Math.max(1, size.width - x - Math.round(size.width * right));
  const height = Math.max(1, size.height - y);
  return image.crop({ x, y, width, height });
}

/** Plain bilinear upscale (BGRA). Windows OCR reads some thin bottom-tooltip
 * lines only at this specific resample, where Electron's own resize drops
 * them. */
function bilinearScale(image, factor) {
  const size = image.getSize();
  if (!size.width || !size.height || !(factor > 0)) return image;
  const width = Math.max(1, Math.round(size.width * factor));
  const height = Math.max(1, Math.round(size.height * factor));
  const source = image.toBitmap();
  const target = Buffer.alloc(width * height * 4, 255);
  const clamp = (value, max) => Math.max(0, Math.min(max - 1, value));
  for (let y = 0; y < height; y += 1) {
    const sy = clamp((y + 0.5) / factor - 0.5, size.height);
    const y0 = Math.floor(sy);
    const y1 = Math.min(size.height - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < width; x += 1) {
      const sx = clamp((x + 0.5) / factor - 0.5, size.width);
      const x0 = Math.floor(sx);
      const x1 = Math.min(size.width - 1, x0 + 1);
      const fx = sx - x0;
      const to = (y * width + x) * 4;
      const i00 = (y0 * size.width + x0) * 4;
      const i10 = (y0 * size.width + x1) * 4;
      const i01 = (y1 * size.width + x0) * 4;
      const i11 = (y1 * size.width + x1) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const top = source[i00 + channel] * (1 - fx) + source[i10 + channel] * fx;
        const bottom = source[i01 + channel] * (1 - fx) + source[i11 + channel] * fx;
        target[to + channel] = Math.round(top * (1 - fy) + bottom * fy);
      }
      target[to + 3] = 255;
    }
  }
  return nativeImage.createFromBitmap(target, { width, height, scaleFactor: 1 });
}

module.exports = { padImage, darkPadImage, invertedImage, bottomCropImage, bilinearScale };
