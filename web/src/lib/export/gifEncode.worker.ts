/// <reference lib="webworker" />

import { GIFEncoder, applyPalette, quantize } from 'gifenc';

interface EncodeRequest {
  png: Blob;
  maxPixels: number;
}

interface EncodeSuccess {
  ok: true;
  bytes: ArrayBuffer;
}

interface EncodeFailure {
  ok: false;
  message: string;
}

const worker = self as unknown as DedicatedWorkerGlobalScope;

worker.onmessage = async (event: MessageEvent<EncodeRequest>) => {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(event.data.png);
    const pixels = bitmap.width * bitmap.height;
    if (pixels > event.data.maxPixels) {
      throw new Error(
        `Snapshot is ${pixels.toLocaleString()} pixels; the limit is ${event.data.maxPixels.toLocaleString()}.`,
      );
    }
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D unavailable');
    context.drawImage(bitmap, 0, 0);
    const imageData = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const palette = quantize(imageData.data, 256);
    const indexed = applyPalette(imageData.data, palette);
    const gif = new GIFEncoder();
    gif.writeFrame(indexed, bitmap.width, bitmap.height, { palette });
    gif.finish();
    const bytes = gif.bytes().slice().buffer;
    worker.postMessage({ ok: true, bytes } satisfies EncodeSuccess, [bytes]);
  } catch (error) {
    worker.postMessage({
      ok: false,
      message: error instanceof Error ? error.message : 'GIF encoding failed',
    } satisfies EncodeFailure);
  } finally {
    bitmap?.close();
  }
};

export {};
