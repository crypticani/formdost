export interface CropOptions {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface ResizeOptions {
  width: number;
  height: number;
  maxKB: number;
  minKB?: number;
  crop?: CropOptions;
  dopStrip?: {
    enabled: boolean;
    name: string;
    dateOfPhoto: string;
  };
}

export interface ResizeResult {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  sizeKB: number;
  quality: number;
  originalWidth: number;
  originalHeight: number;
  originalSizeKB: number;
}

export function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Draw an image onto a target canvas region using cover-fit + zoom + X/Y pan
 * so the subject is never stretched or distorted.
 */
export function drawCroppedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  areaWidth: number,
  areaHeight: number,
  crop: CropOptions = { zoom: 1, offsetX: 0, offsetY: 0 },
): void {
  const zoom = Math.max(1, Math.min(2.5, crop.zoom || 1));
  const normX = Math.max(-100, Math.min(100, crop.offsetX || 0)) / 100;
  const normY = Math.max(-100, Math.min(100, crop.offsetY || 0)) / 100;

  const baseScale = Math.max(
    areaWidth / img.naturalWidth,
    areaHeight / img.naturalHeight,
  );
  const scale = baseScale * zoom;
  const drawWidth = img.naturalWidth * scale;
  const drawHeight = img.naturalHeight * scale;

  const maxPanX = Math.max(0, (drawWidth - areaWidth) / 2);
  const maxPanY = Math.max(0, (drawHeight - areaHeight) / 2);

  const drawX = (areaWidth - drawWidth) / 2 + normX * maxPanX;
  const drawY = (areaHeight - drawHeight) / 2 + normY * maxPanY;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode JPEG image.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality,
    );
  });
}

function drawDopStrip(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  name: string,
  dateOfPhoto: string,
): number {
  const cleanName = name.trim().toUpperCase();
  const cleanDate = dateOfPhoto.trim();
  const lines: string[] = [];
  if (cleanName) lines.push(cleanName);
  if (cleanDate) lines.push(`DOP: ${cleanDate}`);
  if (lines.length === 0) return 0;

  // Proportional strip height (16%–22% of canvas height, bounded for readability)
  const stripHeight = Math.max(
    lines.length === 2 ? 34 : 22,
    Math.min(Math.round(canvasHeight * (lines.length === 2 ? 0.18 : 0.12)), 96),
  );
  const stripY = canvasHeight - stripHeight;
  const borderWidth = Math.max(1, Math.round(canvasWidth * 0.005));

  // Crisp white box with black border
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, stripY, canvasWidth, stripHeight);

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = borderWidth;
  ctx.strokeRect(
    borderWidth / 2,
    stripY + borderWidth / 2,
    canvasWidth - borderWidth,
    stripHeight - borderWidth,
  );

  // Fit bold text inside the strip
  const maxTextWidth = canvasWidth - Math.max(12, Math.round(canvasWidth * 0.06));
  let fontSize = Math.max(
    9,
    Math.floor((stripHeight - borderWidth * 2) / (lines.length === 2 ? 2.5 : 1.5)),
  );

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  while (fontSize > 8) {
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, Arial, sans-serif`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxTextWidth) break;
    fontSize -= 1;
  }

  const centerX = canvasWidth / 2;
  if (lines.length === 1) {
    ctx.fillText(lines[0], centerX, stripY + stripHeight / 2, maxTextWidth);
  } else {
    const lineGap = fontSize * 1.15;
    const midY = stripY + stripHeight / 2;
    ctx.fillText(lines[0], centerX, midY - lineGap / 2, maxTextWidth);
    ctx.fillText(lines[1], centerX, midY + lineGap / 2, maxTextWidth);
  }

  return stripHeight;
}

export async function processImage(
  file: File,
  options: ResizeOptions,
): Promise<ResizeResult> {
  const img = await loadImage(file);
  const targetWidth = Math.max(10, Math.round(options.width));
  const targetHeight = Math.max(10, Math.round(options.height));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  // Solid white background fill (prevents black backgrounds on transparent PNGs)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  const hasDop =
    Boolean(options.dopStrip?.enabled) &&
    Boolean(
      options.dopStrip?.name.trim() || options.dopStrip?.dateOfPhoto.trim(),
    );

  // Reserve bottom strip height if DOP strip is enabled so the image isn't covered
  const estimatedStripHeight = hasDop
    ? drawDopStrip(
        ctx,
        targetWidth,
        targetHeight,
        options.dopStrip!.name,
        options.dopStrip!.dateOfPhoto,
      )
    : 0;

  const availableHeight = Math.max(10, targetHeight - estimatedStripHeight);

  // Cover-fit + crop/pan image inside available area without distortion
  drawCroppedImage(
    ctx,
    img,
    targetWidth,
    availableHeight,
    options.crop ?? { zoom: 1, offsetX: 0, offsetY: 0 },
  );

  // Redraw DOP strip on top to ensure crisp border over any edge pixels
  if (hasDop) {
    drawDopStrip(
      ctx,
      targetWidth,
      targetHeight,
      options.dopStrip!.name,
      options.dopStrip!.dateOfPhoto,
    );
  }

  const maxBytes = Math.max(1, options.maxKB) * 1024;
  const minQuality = 0.1;
  const maxQuality = 0.98;

  // Binary search JPEG quality from 0.1 to 0.98 to stay strictly under maxKB
  let bestBlob = await canvasToJpegBlob(canvas, maxQuality);
  let bestQuality = maxQuality;

  if (bestBlob.size > maxBytes) {
    let low = minQuality;
    let high = maxQuality;
    let candidateBlob: Blob | null = null;
    let candidateQuality = minQuality;

    for (let i = 0; i < 10; i++) {
      const mid = Number(((low + high) / 2).toFixed(4));
      const blob = await canvasToJpegBlob(canvas, mid);
      if (blob.size <= maxBytes) {
        candidateBlob = blob;
        candidateQuality = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (candidateBlob) {
      bestBlob = candidateBlob;
      bestQuality = candidateQuality;
    } else {
      bestBlob = await canvasToJpegBlob(canvas, minQuality);
      bestQuality = minQuality;
    }
  }

  return {
    blob: bestBlob,
    url: URL.createObjectURL(bestBlob),
    width: targetWidth,
    height: targetHeight,
    sizeKB: Number((bestBlob.size / 1024).toFixed(1)),
    quality: bestQuality,
    originalWidth: img.naturalWidth,
    originalHeight: img.naturalHeight,
    originalSizeKB: Number((file.size / 1024).toFixed(1)),
  };
}
