import { PDFDocument, PageSizes } from 'pdf-lib';

export interface PdfResult {
  blob: Blob;
  url: string;
  sizeKB: number;
  pageCount: number;
  withinLimit?: boolean;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not load image "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

function renderImageToJpegBytes(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const scale = Math.min(
    1,
    maxDimension / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode image as JPEG.'));
          return;
        }
        const buffer = await blob.arrayBuffer();
        resolve({
          bytes: new Uint8Array(buffer),
          width,
          height,
        });
      },
      'image/jpeg',
      quality,
    );
  });
}

async function buildA4PdfFromImages(
  images: HTMLImageElement[],
  maxDimension: number,
  quality: number,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const [pageWidth, pageHeight] = PageSizes.A4; // 595.28 x 841.89 pt
  const margin = 20;
  const availWidth = pageWidth - margin * 2;
  const availHeight = pageHeight - margin * 2;

  for (const img of images) {
    const { bytes, width, height } = await renderImageToJpegBytes(
      img,
      maxDimension,
      quality,
    );
    const embedded = await pdfDoc.embedJpg(bytes);
    const page = pdfDoc.addPage(PageSizes.A4);

    const scale = Math.min(availWidth / width, availHeight / height);
    const drawWidth = width * scale;
    const drawHeight = height * scale;
    const x = (pageWidth - drawWidth) / 2;
    const y = (pageHeight - drawHeight) / 2;

    page.drawImage(embedded, {
      x,
      y,
      width: drawWidth,
      height: drawHeight,
    });
  }

  return pdfDoc.save();
}

export async function imagesToPdf(
  files: File[],
  targetKB: number,
): Promise<PdfResult> {
  if (files.length === 0) {
    throw new Error('Please select at least one image.');
  }

  const images = await Promise.all(files.map(loadImageElement));
  const maxBytes = Math.max(10, targetKB) * 1024;

  // Step down resolution tiers if needed so multi-page scans can hit strict KB caps
  const resolutionTiers =
    targetKB <= 200 ? [1000, 750, 550, 400] : [1400, 1050, 800, 550];

  let bestBytes: Uint8Array | null = null;
  let withinLimit = false;

  for (const maxDim of resolutionTiers) {
    const highBytes = await buildA4PdfFromImages(images, maxDim, 0.9);
    if (highBytes.byteLength <= maxBytes) {
      bestBytes = highBytes;
      withinLimit = true;
      break;
    }

    const lowBytes = await buildA4PdfFromImages(images, maxDim, 0.2);
    if (lowBytes.byteLength <= maxBytes) {
      let low = 0.2;
      let high = 0.9;
      let candidate = lowBytes;

      for (let i = 0; i < 6; i++) {
        const mid = Number(((low + high) / 2).toFixed(3));
        const attempt = await buildA4PdfFromImages(images, maxDim, mid);
        if (attempt.byteLength <= maxBytes) {
          candidate = attempt;
          low = mid;
        } else {
          high = mid;
        }
      }

      bestBytes = candidate;
      withinLimit = true;
      break;
    }

    bestBytes = lowBytes;
  }

  const finalBytes = bestBytes ?? (await buildA4PdfFromImages(images, 400, 0.2));
  const blob = new Blob([finalBytes.buffer as ArrayBuffer], {
    type: 'application/pdf',
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    sizeKB: Number((blob.size / 1024).toFixed(1)),
    pageCount: images.length,
    withinLimit,
  };
}

export async function mergePdfs(files: File[]): Promise<PdfResult> {
  if (files.length < 2) {
    throw new Error('Please select at least 2 PDF files to merge.');
  }

  const mergedPdf = await PDFDocument.create();

  for (const file of files) {
    const buffer = await file.arrayBuffer();
    const srcPdf = await PDFDocument.load(buffer);
    const copiedPages = await mergedPdf.copyPages(
      srcPdf,
      srcPdf.getPageIndices(),
    );
    for (const page of copiedPages) {
      mergedPdf.addPage(page);
    }
  }

  const mergedBytes = await mergedPdf.save();
  const blob = new Blob([mergedBytes.buffer as ArrayBuffer], {
    type: 'application/pdf',
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    sizeKB: Number((blob.size / 1024).toFixed(1)),
    pageCount: mergedPdf.getPageCount(),
  };
}
