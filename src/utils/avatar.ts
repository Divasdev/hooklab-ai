const side = 512;
const maxFileBytes = 15_000_000;

const toBlob = (
  canvas: HTMLCanvasElement,
  type: string,
): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, type, 0.86));

/**
 * A square, small copy of a chosen photo, or null when it isn't one. Drawing it
 * again also leaves out what cameras hide in the file, such as the location.
 */
export const prepareAvatar = async (file: File): Promise<Blob | null> => {
  if (!file.type.startsWith('image/') || file.size > maxFileBytes) return null;
  try {
    const picture = await createImageBitmap(file);
    const cut = Math.min(picture.width, picture.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(side, cut);
    canvas.height = canvas.width;
    const context = canvas.getContext('2d');
    if (!context || cut === 0) return null;
    // Photos without a background would turn black as a JPEG.
    context.fillStyle = '#17191f';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      picture,
      (picture.width - cut) / 2,
      (picture.height - cut) / 2,
      cut,
      cut,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    picture.close();
    const webp = await toBlob(canvas, 'image/webp');
    // Browsers that can't write WebP hand back a PNG instead.
    return webp?.type === 'image/webp'
      ? webp
      : await toBlob(canvas, 'image/jpeg');
  } catch {
    return null;
  }
};
