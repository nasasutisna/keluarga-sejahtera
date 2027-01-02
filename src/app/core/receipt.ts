import { formatAmount, toDateString } from './format';

export interface Receipt {
  amount?: number;
  /** Format YYYY-MM-DD */
  date?: string;
  merchant?: string;
  items: ReceiptItem[];
  /** Pajak dan biaya dikurangi diskon; negatif bila lebih banyak diskon */
  adjustment: number;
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

/** Uang yang dibayar dikurangi kembalian; hanya bila keduanya terbaca */
function findPaid(lines: string[]): number | undefined {
  const change = lines.findIndex((line) => /kembali(an)?\b.*\d/i.test(line));
  const cash = lines
    .slice(0, Math.max(change, 0))
    .filter((line) => /\b(tunai|cash|bayar)\b/i.test(line))
    .at(-1);
  const paid = cash ? lastMoney(cash) : undefined;
  const back = /\b0\W*$/.test(lines[change] ?? '') ? 0 : lastMoney(lines[change] ?? '');
  return paid && back !== undefined && paid > back ? paid - back : undefined;
}

const ITEMS_END = /total|t0tal|tota1|tunai|jumlah|harga\s*jual/i;
// "1x 2.000", "2 X 5.000 10.000"; OCR kadang membaca angka 1 sebagai i atau l
const QTY_LINE = /^(\d{1,3}|[il|])\s*[x×]\s*(?=(rp\.?\s*)?\d)/i;
// "SOSRO TEH 300 ML 1 4000 4,000": nama, jumlah, harga satuan, harga seluruhnya
const COLUMNS =
  /^(.*?[a-z]{2}.*?)\s+(\d{1,3}|[il|])\s*[x×]?\s+(\d{1,3}(?:[.,]\d{3})+|\d{1,7})\s+(\d{1,3}(?:[.,]\d{3})+|\d{1,7})\W*$/i;
// "Beras 5kg 1 72.500 72.500": nama, jumlah, lalu harga
const ONE_LINE =
  /^(.*?[a-z]{2}.*?)\s+(?:(\d{1,3})\s*[x×]?\s+)?(?:(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+\s*[x×]?\s*){1,2}\W*$/i;
const NOT_ITEM = /kembali|kasir|npwp|telp|\bjl\b/i;
const DISCOUNT = /diskon|\bdisc|voucher|potongan|hemat/i;
const FEE = /\bppn\b|pajak|\bpb ?1\b|\btax\b|service|servis/i;

const digits = (text: string) => Number(text.replace(/\D/g, ''));

/** Nilai di ujung baris diskon: "(8,000)", "-8.000", "(1)" */
function discountValue(line: string): number {
  // Kurung buka sering terbaca sebagai angka 1: "(8,000)" -> "18,000)"
  const text = /\)\W*$/.test(line) && !line.includes('(') ? line.replace(/1(?=[\d.,]+\)\W*$)/, '') : line;
  return lastMoney(text) ?? digits(/\((\d{1,2})\)\W*$/.exec(text)?.[1] ?? '');
}

/** Rapikan goresan di tepi baris dan "8, 500" yang terpisah spasi */
function tidy(line: string): string {
  return line
    .replace(/(\d[.,]) (?=\d{3}(?!\d))/g, '$1')
    .replace(/\s[—–_]+(?=\s)/g, '')
    .replace(/(\d)[.,](?=\s)/g, '$1')
    .replace(/^\W+(?=[a-z0-9])/i, '');
}

function findItems(rows: string[]): Pick<Receipt, 'items' | 'adjustment'> {
  const items: ReceiptItem[] = [];
  let adjustment = 0;
  let ended = false;
  // Nama barang yang harganya ada di baris berikutnya
  let name = '';
  for (const row of rows) {
    const line = tidy(row);
    if (ITEMS_END.test(line)) {
      name = '';
      ended ||= items.length > 0;
      // Diskon dan pajak bisa ditulis setelah subtotal, tetapi tidak setelah total akhir
      if (ended && !/sub\s*-?\s*total|harga\s*jual|total\s*(item|qty|barang)/i.test(line)) {
        break;
      }
      continue;
    }
    if (DISCOUNT.test(line)) {
      adjustment -= items.length ? discountValue(line) : 0;
      name = '';
      continue;
    }
    if (FEE.test(line)) {
      adjustment += ended ? (lastMoney(line) ?? 0) : 0;
      name = '';
      continue;
    }
    if (ended) {
      continue;
    }
    // Goresan "|" di awal bisa jadi angka 1, jadi dicek pada baris aslinya juga
    const qtyLine = QTY_LINE.test(line) ? line : row;
    const qtyMatch = QTY_LINE.exec(qtyLine);
    if (qtyMatch) {
      const qty = Number(qtyMatch[1]) || 1;
      const prices = qtyLine.slice(qtyMatch[0].length).match(/\d{1,3}(?:[.,]\d{3})+|\d{3,9}/g) ?? [];
      const last = prices.at(-1);
      if (name && last) {
        const price = digits(last);
        items.push({ name, qty, total: prices.length > 1 ? price : price * qty });
      }
      name = '';
      continue;
    }
    if (NOT_ITEM.test(line)) {
      name = '';
      continue;
    }
    const columns = COLUMNS.exec(line);
    if (columns) {
      const qty = Number(columns[2]) || 1;
      const total = digits(columns[4]);
      // Angka kecil hanya dipercaya bila perkaliannya pas, misalnya kantong plastik Rp1
      if (total && (qty * digits(columns[3]) === total || (total >= 100 && digits(columns[3]) >= 100))) {
        items.push({ name: columns[1], qty, total });
        name = '';
        continue;
      }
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
  return { items, adjustment };
}

const itemsTotal = ({ items, adjustment }: Pick<Receipt, 'items' | 'adjustment'>) =>
  items.reduce((sum, i) => sum + i.total, adjustment);

/** Jumlah rincian sama dengan total: tanda kuat bahwa semuanya terbaca benar */
export function isComplete(receipt: Receipt): boolean {
  return receipt.items.length > 0 && itemsTotal(receipt) === receipt.amount;
}

/** Gabungkan beberapa kali baca atas foto yang sama */
export function combineReceipts(results: Receipt[]): Receipt {
  const votes = (amount?: number) => (amount ? results.filter((r) => r.amount === amount).length : 0);
  const amount = results.reduce<number | undefined>(
    (best, r) => (votes(r.amount) > votes(best) ? r.amount : best),
    undefined,
  );
  const best =
    results.find(isComplete) ??
    results.map((r) => ({ ...r, amount })).find(isComplete) ??
    results.reduce((a, b) => (b.items.length > a.items.length ? b : a));
  return {
    ...best,
    amount: isComplete(best) ? best.amount : amount,
    date: best.date ?? results.find((r) => r.date)?.date,
    merchant: best.merchant ?? results.find((r) => r.merchant)?.merchant,
  };
}

/** Isi catatan: nama toko lalu satu barang per baris, dipotong per baris bila terlalu panjang */
export function receiptNote({ merchant, items, adjustment }: Receipt, max: number): string {
  const rows = items.map((i) => `${i.qty > 1 ? `${i.qty}x ` : ''}${i.name} ${formatAmount(i.total)}`);
  if (items.length && adjustment) {
    rows.push(adjustment < 0 ? `Diskon -${formatAmount(-adjustment)}` : `Pajak/biaya ${formatAmount(adjustment)}`);
  }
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
  for (const m of text.matchAll(/\b(20\d{2})[-/.] ?(\d{1,2})[-/.] ?(\d{1,2})\b/g)) {
    const date = validDate(Number(m[1]), Number(m[2]), Number(m[3]), today);
    if (date) return date;
  }
  for (const m of text.matchAll(/\b(\d{1,2})[-/.] ?(\d{1,2})[-/.] ?(20\d{2}|\d{2})\b/g)) {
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

// Nama di kop sering berupa logo yang tidak terbaca, tetapi muncul lagi di kaki struk
const CHAINS: [RegExp, string][] = [
  [/d[o0]?mare/i, 'Indomaret'],
  [/alfamart/i, 'Alfamart'],
  [/alfamidi/i, 'Alfamidi'],
];
const ADDRESS = /^\W*(jl|jln|jalan|kec|kel|kab|kota|npwp|telp)\b/i;

export function parseReceipt(text: string, today = toDateString(new Date())): Receipt {
  const lines = text.split('\n').map((line) => line.trim());
  // Nama toko biasanya baris pertama yang berisi kata
  const heading = lines
    .slice(0, 5)
    .find(
      (line) => /[a-z]{4}/i.test(line) && !ADDRESS.test(line) && !/\d[.,]\d{3}\W*$/.test(line) && !/\d{5}/.test(line),
    );
  const merchant = CHAINS.find(([pattern]) => pattern.test(text))?.[1] ?? heading;
  const found = findItems(lines);
  const total = findAmount(lines);
  const paid = findPaid(lines);
  return {
    // Total yang salah baca bisa dikoreksi bila rincian barang cocok dengan uang yang dibayar
    amount: paid && itemsTotal(found) === paid ? paid : (total ?? paid),
    date: findDate(text, today),
    merchant: merchant?.replace(/^[^a-z0-9]+|[^a-z0-9.)]+$/gi, '').slice(0, 100),
    ...found,
  };
}
