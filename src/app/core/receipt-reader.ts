import { Injectable } from '@angular/core';

import { combineReceipts, isComplete, parseReceipt } from './receipt';
import type { Receipt } from './receipt';

const MIN_WIDTH = 1000;
const MAX_WIDTH = 1600;
/** Tinggi huruf (piksel) yang paling mudah dibaca mesin OCR */
const TEXT_HEIGHT = 30;

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ratakan pencahayaan: tiap titik dibandingkan dengan rata-rata sekitarnya agar bayangan hilang */
function flatten({ data, width, height }: ImageData): void {
  const row = width + 1;
  // Jumlah kumulatif agar rata-rata area mana pun cukup dihitung dari empat angka
  const sums = new Float64Array(row * (height + 1));
  const gray = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    let line = 0;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      line += gray[i];
      sums[(y + 1) * row + x + 1] = sums[y * row + x + 1] + line;
    }
  }
  const radius = Math.round(TEXT_HEIGHT * 1.3);
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius) * row;
    const bottom = Math.min(height, y + radius) * row;
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius);
      const sum = sums[bottom + right] - sums[top + right] - sums[bottom + left] + sums[top + left];
      const mean = (sum * row) / ((right - left) * (bottom - top)) || 1;
      const i = y * width + x;
      // Di bawah 45% rata-rata jadi hitam, di atas 95% jadi putih
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = (gray[i] / mean - 0.45) * 510;
    }
  }
}

function prepare(image: ImageBitmap, area: Area, scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  flatten(pixels);
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/** OCR berjalan di perangkat; foto tidak dikirim ke server mana pun */
@Injectable({ providedIn: 'root' })
export class ReceiptReader {
  async read(file: Blob): Promise<Receipt> {
    // Dimuat hanya saat dipakai agar aplikasi tetap ringan
    const { createWorker, OEM, PSM } = (await import('tesseract.js')).default;
    const path = (name: string) => new URL(`assets/ocr/${name}`, document.baseURI).href;
    const worker = await createWorker('ind', OEM.LSTM_ONLY, {
      workerPath: path('worker.min.js'),
      corePath: path('core'),
      langPath: path('lang'),
    });
    const image = await createImageBitmap(file);
    try {
      // Satu blok: nama barang dan harganya yang berjauhan tetap terbaca sebaris
      // debug_file: pesan informasi mesin OCR tidak perlu muncul sebagai error di console
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, debug_file: '/dev/null' });
      const scan = async (area: Area, scale: number) => {
        const canvas = prepare(image, area, scale);
        const { data } = await worker.recognize(canvas, { rotateAuto: true }, { text: true, blocks: true });
        const words = (data.blocks ?? [])
          .flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
          .filter((w) => w.confidence > 60 && /[a-z0-9]{3}/i.test(w.text))
          .map((w) => w.bbox);
        return { receipt: parseReceipt(data.text), words };
      };
      const whole = { x: 0, y: 0, width: image.width, height: image.height };
      const scale = Math.min(Math.max(image.width, MIN_WIDTH), MAX_WIDTH) / image.width;
      const { receipt: first, words } = await scan(whole, scale);
      const results = [first];
      const done = () => results.some(isComplete) && results.some((r) => r.date);
      if (done()) {
        return combineReceipts(results);
      }

      // Belum cocok: potong ke area tulisan dan samakan ukuran hurufnya, lalu baca lagi
      let area = whole;
      let next = scale * 1.4;
      if (words.length >= 10) {
        const heights = words.map((w) => w.y1 - w.y0).sort((a, b) => a - b);
        const height = heights[Math.floor(heights.length / 2)];
        const margin = height * 3;
        const x = Math.max(0, (Math.min(...words.map((w) => w.x0)) - margin) / scale);
        const y = Math.max(0, (Math.min(...words.map((w) => w.y0)) - margin) / scale);
        const right = Math.min(image.width, (Math.max(...words.map((w) => w.x1)) + margin) / scale);
        const bottom = Math.min(image.height, (Math.max(...words.map((w) => w.y1)) + margin) / scale);
        area = { x, y, width: right - x, height: bottom - y };
        next = (scale * TEXT_HEIGHT) / height;
      }
      // Kanvas yang terlalu besar bisa gagal di HP
      const limit = Math.min(2400 / area.width, 5000 / area.height);
      for (const factor of [1, 0.75]) {
        results.push((await scan(area, Math.min(next, limit) * factor)).receipt);
        if (done()) {
          break;
        }
      }
      return combineReceipts(results);
    } finally {
      image.close();
      await worker.terminate();
    }
  }
}
