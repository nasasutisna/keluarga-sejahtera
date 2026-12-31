import { Injectable } from '@angular/core';

import { parseReceipt } from './receipt';
import type { Receipt } from './receipt';

const MAX_WIDTH = 1600;

/** Ubah ukuran dan jadikan hitam-putih agar lebih cepat dan mudah dibaca */
function prepare(image: ImageBitmap, width: number): HTMLCanvasElement {
  const scale = width / image.width;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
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
      // Struk berupa satu kolom panjang
      // debug_file: pesan informasi mesin OCR tidak perlu muncul sebagai error di console
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN, debug_file: '/dev/null' });
      const scan = async (width: number) => parseReceipt((await worker.recognize(prepare(image, width))).data.text);
      const width = Math.min(image.width, MAX_WIDTH);
      const first = await scan(width);
      const complete = (r: Receipt) => r.items.reduce((sum, i) => sum + i.total, 0) === r.amount;
      if (first.amount && first.date && complete(first)) {
        return first;
      }
      // Ukuran huruf sangat memengaruhi hasil: coba sekali lagi dengan ukuran lain
      const second = await scan(width < 1000 ? width * 2 : width / 2);
      const amount = first.amount ?? second.amount;
      // Utamakan rincian yang jumlahnya cocok dengan total, lalu yang paling banyak
      const matches = [first, second].find((r) => complete({ ...r, amount }));
      const longest = second.items.length > first.items.length ? second : first;
      return {
        items: (matches ?? longest).items,
        amount,
        date: first.date ?? second.date,
        merchant: first.merchant ?? second.merchant,
      };
    } finally {
      image.close();
      await worker.terminate();
    }
  }
}
