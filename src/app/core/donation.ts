export interface DonationAccount {
  bank: string;
  number: string;
  holder: string;
}

/** Donasi untuk developer, tampil di Pengaturan. Yang kosong tidak ditampilkan. */
export const DONATION: { url: string; accounts: DonationAccount[] } = {
  /** Link donasi, mis. Saweria/Trakteer */
  url: '',
  /** Contoh: { bank: 'BCA', number: '1234567890', holder: 'Nama Pemilik' } */
  accounts: [{ bank: 'BCA', number: '7006718492', holder: 'Nasa Sutisna' }],
};
