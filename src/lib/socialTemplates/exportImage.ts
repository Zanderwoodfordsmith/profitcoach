/**
 * Turns a design on screen into a PNG (and a carousel into a PDF) in the browser.
 * Fonts are embedded from /social-templates so the file matches the preview.
 */
import { toBlob } from "html-to-image";
import { PDFDocument } from "pdf-lib";

let fontCssPromise: Promise<string> | null = null;

async function toDataUri(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function fontEmbedCss(): Promise<string> {
  if (!fontCssPromise) {
    fontCssPromise = (async () => {
      const [fig, cav, mar] = await Promise.all(
        ["figtree", "caveat", "permanent-marker"].map((f) => toDataUri(`/social-templates/${f}.woff2`))
      );
      return `@font-face{font-family:Fig;src:url(${fig}) format('woff2');font-weight:100 900}
@font-face{font-family:STCaveat;src:url(${cav}) format('woff2');font-weight:400 700}
@font-face{font-family:STMarker;src:url(${mar}) format('woff2')}`;
    })().catch((e) => {
      fontCssPromise = null;
      throw e;
    });
  }
  return fontCssPromise;
}

/** The frame node must be drawn at full size (scale it with a parent, not itself). */
export async function frameToPng(node: HTMLElement, w: number, h: number): Promise<Blob> {
  await document.fonts?.ready;
  const opts = { width: w, height: h, pixelRatio: 1, fontEmbedCSS: await fontEmbedCss(), backgroundColor: "#ffffff" };
  // The first pass loads every picture (Safari often draws them blank first time).
  await toBlob(node, opts);
  const blob = await toBlob(node, opts);
  if (!blob) throw new Error("Could not make the picture.");
  return blob;
}

export async function pngsToPdf(pngs: Blob[], w: number, h: number): Promise<Blob> {
  const pdf = await PDFDocument.create();
  for (const png of pngs) {
    const img = await pdf.embedPng(await png.arrayBuffer());
    const page = pdf.addPage([w, h]);
    page.drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
