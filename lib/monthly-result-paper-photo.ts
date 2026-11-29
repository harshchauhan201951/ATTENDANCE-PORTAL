/** Prepare an uploaded paper photo for PDF embedding without cropping its frame. */
async function loadPhoto(url: string): Promise<{ image: CanvasImageSource; width: number; height: number; release: () => void }> {
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) throw new Error("A paper photo could not be prepared for the PDF.");
  const blob = await response.blob();
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
    return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
  }
  const image = new Image();
  image.crossOrigin = "anonymous";
  const objectUrl = URL.createObjectURL(blob);
  image.src = objectUrl;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("A paper photo could not be prepared for the PDF."));
  });
  return { image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(objectUrl) };
}

function prepareCanvas(width: number, height: number, image: CanvasImageSource, quality: number, mime: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Paper photo could not be prepared for the PDF.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL(mime, quality);
}

export async function paperPhotoAsPng(url: string): Promise<string> {
  const photo = await loadPhoto(url);
  try {
    if (!photo.width || !photo.height) throw new Error("A paper photo has invalid image dimensions.");
    return prepareCanvas(photo.width, photo.height, photo.image, 1, "image/png");
  } finally {
    photo.release();
  }
}

/** Downscale and JPEG-compress answer sheets for much faster overall class PDFs. */
export async function paperPhotoAsJpeg(url: string): Promise<string> {
  const photo = await loadPhoto(url);
  try {
    if (!photo.width || !photo.height) throw new Error("A paper photo has invalid image dimensions.");
    const scale = Math.min(1, 1800 / photo.width, 2400 / photo.height);
    return prepareCanvas(Math.max(1, Math.round(photo.width * scale)), Math.max(1, Math.round(photo.height * scale)), photo.image, 0.78, "image/jpeg");
  } finally {
    photo.release();
  }
}
