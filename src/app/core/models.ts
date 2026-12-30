export type TransactionType = 'income' | 'expense';

export interface Category {
  id: string;
  name: string;
  icon: string;
  type: TransactionType;
  /** Dompet tempat kategori ini bisa dipilih */
  wallets: WalletKind[];
}

export type WalletKind = 'family' | 'personal';

/** Kategori pengeluaran keluarga untuk memberi uang ke anggota */
export const ALLOWANCE = 'jatah';

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Rupiah, bilangan bulat */
  amount: number;
  categoryId: string;
  /** Tanggal lokal, format YYYY-MM-DD */
  date: string;
  note: string;
  /** Siapa yang mencatat (hanya data server) */
  authorName?: string;
  /** Kosong = dompet keluarga, selain itu id pemilik dompet pribadi */
  ownerId?: string;
  /** Penerima, hanya untuk jatah */
  recipientId?: string | null;
  recipientName?: string | null;
  /** Baris turunan (jatah yang diterima), tidak bisa diubah dari sini */
  readonly?: boolean;
}

/** Batas pengeluaran per bulan untuk tiap kategori */
export type Budgets = Record<string, number>;

/** Kategori pengeluaran tambahan milik keluarga */
export interface CustomCategory {
  id: string;
  name: string;
  icon: string;
}

export interface FinanceData {
  transactions: Transaction[];
  budgets: Budgets;
  categories?: CustomCategory[];
  /** Jatah bulanan per id anggota (hanya data server) */
  allowances?: Record<string, number>;
}

const BOTH: WalletKind[] = ['family', 'personal'];
const FAMILY: WalletKind[] = ['family'];
const PERSONAL: WalletKind[] = ['personal'];

const category = (id: string, name: string, icon: string, type: TransactionType, wallets = BOTH): Category => ({
  id,
  name,
  icon,
  type,
  wallets,
});

/** Harus sama dengan CATEGORY_RULES di backend */
export const CATEGORIES: Category[] = [
  category('gaji', 'Gaji', '💼', 'income'),
  category('usaha', 'Usaha', '🏪', 'income'),
  category('bonus', 'Bonus / THR', '🎁', 'income'),
  category('masuk-lain', 'Lainnya', '💰', 'income'),
  // Hanya tampilan: jatah yang masuk ke dompet pribadi
  category('jatah-masuk', 'Jatah dari keluarga', '💝', 'income', []),
  category(ALLOWANCE, 'Jatah Anggota', '💝', 'expense', FAMILY),
  category('jajan', 'Jajan', '🧋', 'expense', PERSONAL),
  category('perawatan', 'Perawatan', '💄', 'expense', PERSONAL),
  category('makan', 'Makan', '🍚', 'expense'),
  category('belanja', 'Belanja', '🛒', 'expense'),
  category('tagihan', 'Listrik & Air', '💡', 'expense', FAMILY),
  category('pulsa', 'Pulsa & Internet', '📱', 'expense'),
  category('transport', 'Transportasi', '🛵', 'expense'),
  category('sekolah', 'Sekolah Anak', '🎓', 'expense', FAMILY),
  category('kesehatan', 'Kesehatan', '💊', 'expense'),
  category('cicilan', 'Cicilan', '🏠', 'expense', FAMILY),
  category('sedekah', 'Sedekah', '🤲', 'expense'),
  category('tabungan', 'Tabungan', '🐷', 'expense'),
  category('hiburan', 'Hiburan', '🎉', 'expense'),
  category('keluar-lain', 'Lainnya', '📦', 'expense'),
];

/** Bawaan ditambah kategori keluarga, "Lainnya" tetap paling akhir */
export function allCategories(custom: CustomCategory[] = []): Category[] {
  const added = custom.map((c) => category(c.id, c.name, c.icon, 'expense', FAMILY));
  const last = CATEGORIES.findIndex((c) => c.id === 'keluar-lain');
  return [...CATEGORIES.slice(0, last), ...added, ...CATEGORIES.slice(last)];
}
