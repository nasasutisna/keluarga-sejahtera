import { formatAmount, toDateString } from './format';

export interface Receipt {
  amount?: number;
  /** Format YYYY-MM-DD */
  date?: string;
  merchant?: string;
  items: ReceiptItem[];
}

export interface ReceiptItem {
  name: string;
  qty: number;
  /** Harga seluruhnya untuk barang ini */
  total: number;
}

// Dari yang paling meyakinkan sampai yang paling umum
const TOTAL_LABELS = [/grand\s*total/, /total\s*(belanja|bayar|pembayaran|tagihan)/, /\btotal\b|\bjumlah\b/];
const NOT_TOTAL =
  /sub\s*-?\s*total|total\s*(item|qty|barang|disc|disk|diskon|hemat|poin|point|ppn|pajak)|kembali|hemat/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mei|may', 'jun', 'jul', 'agu|agt|aug', 'sep', 'okt|oct', 'nov', 'des|dec'];

/** "45.000", "45,000", "45 000", "Rp45.000,00" -> 45000; angka terakhir di baris */
function lastMoney(line: string): number | undefined {
  const found = line.match(/\d{1,3}(?:[.,] ?\d{3})+(?:[.,]\d{2}(?!\d))?|\d{3,9}(?:[.,]\d{2}(?!\d))?/g);
  const last = found?.at(-1)?.replace(/[.,]\d{2}$/, '');
  return last ? Number(last.replace(/\D/g, '')) || undefined : undefined;
}

function findAmount(lines: string[]): number | undefined {
  // OCR sering membaca huruf O pada "TOTAL" sebagai angka nol
  const labels = lines.map((line) => line.toLowerCase().replace(/t0tal|tota1/g, 'total'));
  for (const label of TOTAL_LABELS) {
    for (let i = 0; i < lines.length; i++) {
      if (!label.test(labels[i]) || NOT_TOTAL.test(labels[i])) {
        continue;
      }
      // Kadang angkanya turun ke baris berikutnya
      const next = /^\s*(rp)?[\s.:]*[\d.,]+\s*$/i.test(lines[i + 1] ?? '') ? lines[i + 1] : '';
      const amount = lastMoney(lines[i]) ?? lastMoney(next);
      if (amount) {
        return amount;
      }
    }
  }
  return undefined;
}

const ITEMS_END = /total|t0tal|tota1|tunai|jumlah/i;
// "1x 2.000", "2 X 5.000 10.000"; OCR kadang membaca angka 1 sebagai i atau l
const QTY_LINE = /^(\d{1,3}|[il|])\s*[x×]\s*(?=(rp\.?\s*)?\d)/i;
// "Beras 5kg 1 72.500 72.500": nama, jumlah, lalu harga
const ONE_LINE =
  /^(.*?[a-z]{2}.*?)\s+(?:(\d{1,3})\s*[x×]?\s+)?(?:(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+\s*[x×]?\s*){1,2}\W*$/i;
const NOT_ITEM = /diskon|disc|hemat|ppn|pajak|kembali|kasir|npwp|telp|\bjl\b/i;

function findItems(lines: string[]): ReceiptItem[] {
  const items: ReceiptItem[] = [];
  // Nama barang yang harganya ada di baris berikutnya
  let name = '';
  for (const line of lines) {
    if (ITEMS_END.test(line) && items.length) {
      break;
    }
    const qtyMatch = QTY_LINE.exec(line);
    if (qtyMatch) {
      const qty = Number(qtyMatch[1]) || 1;
      const prices = line.slice(qtyMatch[0].length).match(/\d{1,3}(?:[.,]\d{3})+|\d{3,9}/g) ?? [];
      const last = prices.at(-1);
      if (name && last) {
        const price = Number(last.replace(/\D/g, ''));
        items.push({ name, qty, total: prices.length > 1 ? price : price * qty });
      }
      name = '';
      continue;
    }
    if (NOT_ITEM.test(line) || ITEMS_END.test(line)) {
      name = '';
      continue;
    }
    const single = ONE_LINE.exec(line);
    const total = single ? lastMoney(line) : undefined;
    if (single && total) {
      items.push({ name: single[1], qty: Number(single[2]) || 1, total });
      name = '';
    } else {
      name = /[a-z]{2}/i.test(line) ? line : '';
    }
  }
  return items;
}

/** Isi catatan: nama toko lalu satu barang per baris, dipotong per baris bila terlalu panjang */
export function receiptNote({ merchant, items }: Receipt, max: number): string {
  const rows = items.map((i) => `${i.qty > 1 ? `${i.qty}x ` : ''}${i.name} ${formatAmount(i.total)}`);
  const all = [...(merchant ? [merchant] : []), ...rows];
  let note = all.join('\n');
  for (let kept = all.length - 1; note.length > max && kept > 0; kept--) {
    note = `${all.slice(0, kept).join('\n')}\n+${all.length - kept} barang lain`;
  }
  return note.slice(0, max);
}

function validDate(y: number, m: number, d: number, today: string): string | undefined {
  const date = new Date(y, m - 1, d);
  const text = toDateString(date);
  const real = date.getMonth() === m - 1 && date.getDate() === d;
  // Tanggal masa depan atau terlalu lama hampir pasti salah baca
  return real && y >= 2000 && text <= today ? text : undefined;
}

function findDate(text: string, today: string): string | undefined {
  const year = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));
  for (const m of text.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
    const date = validDate(Number(m[1]), Number(m[2]), Number(m[3]), today);
    if (date) return date;
  }
  for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/g)) {
    const date = validDate(year(m[3]), Number(m[2]), Number(m[1]), today);
    if (date) return date;
  }
  for (const m of text.matchAll(/\b(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](20\d{2}|\d{2})\b/gi)) {
    const month = MONTHS.findIndex((names) => new RegExp(`^(${names})$`, 'i').test(m[2]));
    const date = month < 0 ? undefined : validDate(year(m[3]), month + 1, Number(m[1]), today);
    if (date) return date;
  }
  return undefined;
}

export function parseReceipt(text: string, today = toDateString(new Date())): Receipt {
  const lines = text.split('\n').map((line) => line.trim());
  // Nama toko biasanya baris pertama yang berisi kata
  const merchant = lines.slice(0, 5).find((line) => /[a-z]{4}/i.test(line));
  return {
    amount: findAmount(lines),
    date: findDate(text, today),
    merchant: merchant?.replace(/^[^a-z0-9]+|[^a-z0-9.)]+$/gi, '').slice(0, 100),
    items: findItems(lines),
  };
}
