import { zipSync } from "fflate";
import type { jsPDF as JsPdfDocument } from "jspdf";

let sealImagePromise: Promise<HTMLImageElement> | null = null;
let signatureImagePromise: Promise<HTMLImageElement> | null = null;

async function loadImageDataUrl(path: string) {
  const response = await fetch(path, { cache: "force-cache" });
  if (!response.ok) throw new Error(`Could not load academy branding image: ${path}`);
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read academy branding image: ${path}`));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

async function loadHtmlImage(path: string) {
  const src = await loadImageDataUrl(path);
  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onerror = () => reject(new Error(`Could not prepare academy branding image: ${path}`));
    image.onload = () => resolve(image);
    image.src = src;
  });
}

const safeFilePart = (value: string) => value.replace(/[^a-z0-9_-]+/gi, "_").replace(/^_+|_+$/g, "") || "report";

/** Renders each PDF page as a high-resolution PNG and bundles the pages in one ZIP. */
export async function downloadPdfPagesAsImages(pdf: JsPdfDocument, fileName: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();

  const document = await pdfjs.getDocument({ data: new Uint8Array(pdf.output("arraybuffer")), useSystemFonts: true }).promise;
  sealImagePromise ??= loadHtmlImage("/racer-academy-official-seal.png");
  signatureImagePromise ??= loadHtmlImage("/racer-academy-digital-mark.png");
  const [seal, signature] = await Promise.all([sealImagePromise, signatureImagePromise]);
  const imageFiles: Record<string, Uint8Array> = {};
  const baseName = safeFilePart(fileName.replace(/\.pdf$/i, ""));

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = window.document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    const footerHeight = 112;
    canvas.height = Math.ceil(viewport.height) + footerHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image export is unavailable in this browser.");

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    const footerTop = Math.ceil(viewport.height);
    context.fillStyle = "#f5f8ff";
    context.fillRect(0, footerTop, canvas.width, footerHeight);
    context.fillStyle = "#d9e3f1";
    context.fillRect(0, footerTop, canvas.width, 2);
    const sealSize = 88;
    const signatureWidth = Math.min(250, Math.round(canvas.width * 0.28));
    const signatureHeight = signatureWidth * (signature.height / signature.width);
    const rightPad = 22;
    const sealX = canvas.width - rightPad - sealSize;
    const signatureX = sealX - 14 - signatureWidth;
    context.drawImage(signature, signatureX, footerTop + (footerHeight - signatureHeight) / 2, signatureWidth, signatureHeight);
    context.drawImage(seal, sealX, footerTop + (footerHeight - sealSize) / 2, sealSize, sealSize);
    context.fillStyle = "#193b72";
    context.font = "bold 16px Arial, Helvetica, sans-serif";
    context.fillText("RACER ACADEMY", 24, footerTop + 43);
    context.font = "12px Arial, Helvetica, sans-serif";
    context.fillStyle = "#60738f";
    context.fillText("Digitally signed and sealed report", 24, footerTop + 66);
    const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not prepare a report page image.")), "image/png"));
    imageFiles[`${baseName}_PAGE_${String(pageNumber).padStart(3, "0")}.png`] = new Uint8Array(await png.arrayBuffer());
    canvas.width = 0;
    canvas.height = 0;
  }

  await document.destroy();
  const zip = zipSync(imageFiles, { level: 4 });
  const url = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
  const link = window.document.createElement("a");
  link.href = url;
  link.download = `${baseName}_IMAGES.zip`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
