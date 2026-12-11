import { applyColormapToImageData } from './colormaps';
import type { ColormapName } from './types';
import { fetchSatelliteImageAsBlob, type SatelliteSource } from './live-feed';

export interface ColorizedFrame {
  dataUrl: string;
  bounds: [[number, number], [number, number]];
  date: string;
  daysBack: number;
  width: number;
  height: number;
}

/** GIBS/WMS bbox strings are "south,west,north,east" (EPSG:4326 lat/lon order). */
export function parseBbox(bbox: string): [[number, number], [number, number]] {
  const [south, west, north, east] = bbox.split(',').map(Number);
  return [
    [south, west],
    [north, east],
  ];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load satellite image from proxy'));
    img.src = src;
  });
}

/**
 * NASA fills orbital swath gaps and cloud/ocean no-data areas with pure black
 * pixels. This marks near-black source pixels as transparent instead of
 * colorizing them.
 */
const NO_DATA_THRESHOLD = 10; // R+G+B channels all below this = treated as no-data

/** A frame is "usable" only if at least this fraction of pixels has real data. */
const MIN_DATA_FRACTION = 0.02;

/** How many extra days to step back when a day has no data. */
const MAX_EXTRA_DAYS = 4;

export function maskNoDataAsTransparent(rawData: ImageData, colorized: ImageData): number {
  const src = rawData.data;
  const dst = colorized.data;
  let valid = 0;
  for (let i = 0; i < src.length; i += 4) {
    if (src[i] < NO_DATA_THRESHOLD && src[i + 1] < NO_DATA_THRESHOLD && src[i + 2] < NO_DATA_THRESHOLD) {
      dst[i + 3] = 0; // fully transparent — "no data," not "a dark reading"
    } else {
      valid++;
    }
  }
  return valid / (src.length / 4);
}

/**
 * Fetches the latest raw frame for a satellite source (via the satellite-proxy
 * edge function, which sidesteps GIBS' CORS restrictions) and runs it through
 * ResQvision's own colormap pipeline — the same one used on the Colorize page.
 * This is what actually makes the live map "ResQvision-colorized" rather than
 * just displaying NASA's own pre-rendered imagery.
 *
 * GIBS returns a blank (black) 200 response when a date has no data yet, so we
 * check each frame for real data and step back a day until we find one.
 */
export async function fetchAndColorizeLiveFrame(
  source: SatelliteSource,
  colormap: ColormapName,
  intensity: number,
  daysBack = 1
): Promise<ColorizedFrame> {
  let lastError: unknown = null;
  let sawBlankFrame = false;

  for (let extra = 0; extra <= MAX_EXTRA_DAYS; extra++) {
    const tryDaysBack = daysBack + extra;
    try {
      const { blob, date, daysBack: actualDaysBack } = await fetchSatelliteImageAsBlob(source, tryDaysBack);
      const objectUrl = URL.createObjectURL(blob);

      try {
        const img = await loadImage(objectUrl);
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable in this browser');
        ctx.drawImage(img, 0, 0);

        const rawData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const colorized = applyColormapToImageData(rawData, colormap, intensity);
        const dataFraction = maskNoDataAsTransparent(rawData, colorized);
        ctx.putImageData(colorized, 0, 0);

        const frame: ColorizedFrame = {
          dataUrl: canvas.toDataURL('image/png'),
          bounds: parseBbox(source.bbox),
          date,
          daysBack: actualDaysBack,
          width: canvas.width,
          height: canvas.height,
        };

        if (dataFraction >= MIN_DATA_FRACTION) return frame; // real data — done
        sawBlankFrame = true;
        // otherwise: blank frame, try one day further back
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (sawBlankFrame) {
    throw new Error(`No usable satellite pixels found for ${source.name} after checking ${MAX_EXTRA_DAYS + 1} dates.`);
  }
  throw lastError instanceof Error ? lastError : new Error('Live fetch failed');
}
