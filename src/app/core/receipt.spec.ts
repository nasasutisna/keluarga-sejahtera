import { parseReceipt, receiptNote } from './receipt';

const TODAY = '2026-12-31';

describe('parseReceipt', () => {
  it('mengambil total, bukan subtotal, tunai, atau kembalian', () => {
    const text = `TOKO MAJU JAYA
Jl. Melati No. 5
12/12/2026 14:03
Beras 5kg    1   72.500   72.500
SUBTOTAL               72.500
TOTAL ITEM                  1
TOTAL                  72.500
TUNAI                 100.000
KEMBALI                27.500`;
    expect(parseReceipt(text, TODAY)).toMatchObject({ amount: 72500, date: '2026-12-12', merchant: 'TOKO MAJU JAYA' });
  });

  it('mendahulukan grand total dan membaca format lain', () => {
    const text = `** Sumber Rejeki **
3 Des 26
Total 40.000
Grand Total : Rp 44,400.00`;
    expect(parseReceipt(text, TODAY)).toMatchObject({ amount: 44400, date: '2026-12-03', merchant: 'Sumber Rejeki' });
  });

  it('membaca angka di baris berikutnya dan T0TAL', () => {
    expect(parseReceipt('T0TAL BELANJA\nRp 15.000', TODAY).amount).toBe(15000);
  });

  it('melewati baris sampah sebelum nama toko', () => {
    expect(parseReceipt('EL\nHF Ge\nAlfamart\nTotal Rp38.000', TODAY).merchant).toBe('Alfamart');
  });

  it('mengambil rincian barang satu atau dua baris', () => {
    const text = `Alfamart
Jl. Kenangan
18.7.2024 08:49 #281
Cimory
ix 2.000          2.000
Le Minerale
2x 4.000
Beras 5kg    1   72.500   72.500
Total Rp82.500
Tunai Rp100.000`;
    const receipt = parseReceipt(text, TODAY);
    expect(receiptNote(receipt, 1000)).toBe('Alfamart\nCimory 2.000\n2x Le Minerale 8.000\nBeras 5kg 72.500');
    expect(receiptNote(receipt, 40)).toBe('Alfamart\nCimory 2.000\n+2 barang lain');
  });

  it('tidak menebak bila total atau tanggal tidak jelas', () => {
    const result = parseReceipt('WARUNG\n31/02/2026\n01/01/2030\nTUNAI 50.000', TODAY);
    expect(result.amount).toBeUndefined();
    expect(result.date).toBeUndefined();
  });
});
