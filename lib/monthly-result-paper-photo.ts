/** Prepare an uploaded paper photo for PDF embedding without cropping its frame. */
export async function paperPhotoAsPng(url: string): Promise<string> {
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) throw new Error("A paper photo could not be prepared for the PDF.");
  const blob = await response.blob();
  const canvas = document.createElement("canvas");
  let width = 0;
  let height = 0;
  let draw: (context: CanvasRenderingContext2D) => void;
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
    width = bitmap.width;
    height = bitmap.height;
    draw = (context) => context.drawImage(bitmap, 0, 0, width, height);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Paper photo could not be prepared for the PDF.");
    draw(context);
    bitmap.close();
  } else {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = URL.createObjectURL(blob);
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("A paper photo could not be prepared for the PDF."));
    });
    width = image.naturalWidth;
    height = image.naturalHeight;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Paper photo could not be prepared for the PDF.");
    context.drawImage(image, 0, 0, width, height);
    URL.revokeObjectURL(image.src);
  }
  if (!width || !height) throw new Error("A paper photo has invalid image dimensions.");
  return canvas.toDataURL("image/png");
}
