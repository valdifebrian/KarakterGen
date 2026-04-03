/**
 * Image Processing Utilities
 */

/**
 * Remove solid green (chroma key) background from an image
 * Converts green pixels to transparent
 */
export async function removeGreenBackground(blob: Blob): Promise<Blob> {
  try {
    const img = await createImageFromBlob(blob);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return blob;

    canvas.width = img.width;
    canvas.height = img.height;
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Chroma key green threshold
    const greenThreshold = 100;
    const tolerance = 40;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      // Check if pixel is green (chroma key)
      if (g > greenThreshold && g > r + tolerance && g > b + tolerance) {
        data[i + 3] = 0; // Make transparent
      }
    }

    ctx.putImageData(imageData, 0, 0);

    return new Promise((resolve) => {
      canvas.toBlob((result) => resolve(result || blob), 'image/png');
    });
  } catch (error) {
    console.error('Failed to remove green background:', error);
    return blob;
  }
}

/**
 * Generate a 256x256 thumbnail from a Blob
 */
export async function generateThumbnail(blob: Blob): Promise<Blob | null> {
  try {
    const img = await createImageFromBlob(blob);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = 256;
    canvas.height = 256;

    // Calculate crop to center-fill 256x256
    const scale = Math.max(256 / img.width, 256 / img.height);
    const x = (img.width - 256 / scale) / 2;
    const y = (img.height - 256 / scale) / 2;
    const w = 256 / scale;
    const h = 256 / scale;

    ctx.drawImage(img, x, y, w, h, 0, 0, 256, 256);

    return new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/webp', 0.8);
    });
  } catch (error) {
    console.error('Failed to generate thumbnail:', error);
    return null;
  }
}

function createImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(blob);
  });
}

/**
 * Resize image to target dimensions
 */
export async function resizeImage(
  blob: Blob,
  targetWidth: number,
  targetHeight: number
): Promise<Blob> {
  const img = await createImageFromBlob(blob);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context not available');

  canvas.width = targetWidth;
  canvas.height = targetHeight;
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  return new Promise((resolve) => {
    canvas.toBlob(
      (res) => resolve(res || blob),
      'image/png'
    );
  });
}