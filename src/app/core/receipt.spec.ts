import { combineReceipts, isComplete, parseReceipt, receiptNote } from './receipt';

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

  // Teks di bawah adalah hasil OCR asli, termasuk salah bacanya
  it('membaca struk Indomaret dengan voucher', () => {
    const text = `KEC.TAMPAN, KOTA PEKANBARU, 28293
18.12.26-13:29/4.6.2/TLS9-14314/REVAL /02
IDM SENDOK PLSTK 105 1 9900 9,900
SOSRO TEH KTK 300 HL 1 4000 4.000
| S/Q CHO FRUITENUT 52 1 22500 — 22,500
VOUCHER : — 18,000)
MILO CHOCO CUBEG7.5G | 14500 14,500
TEBS ZERO LYCHEE 300 1 4300 4,300
TOTAL BELANJA : — 47,200
TUNAI : 47,200
ANDA HEMAT : 8,000
PPN : DPP: 45,586 PPNz 5,470
HARGA JUAL : 49,730
KLIKINDOMARE 1`;
    const receipt = parseReceipt(text, TODAY);
    expect(receipt).toMatchObject({ amount: 47200, date: '2026-12-18', merchant: 'Indomaret', adjustment: -8000 });
    expect(receipt.items.map((i) => i.total)).toEqual([9900, 4000, 22500, 14500, 4300]);
    expect(receipt.items[2].name).toBe('S/Q CHO FRUITENUT 52');
    expect(isComplete(receipt)).toBe(true);
    expect(receiptNote(receipt, 1000)).toContain('\nDiskon -8.000');
  });

  it('membaca angka berspasi, barang Rp1, dan diskon setelah harga jual', () => {
    const text = `JATINANGOR KM. 20 - SUMEDA
14.09. 16- 06:46 2.0.31 91411S/ALIA MU/O1
S/ROTI KRIM KEJU 72G 4 4500 18,000
CIMORY MIX BERRY 225 1 8500 8, 500
CAFELA EXPRESO 200ML 1 3500 3, 500
FF LOW FAT VAN 225 1 5200 5, 200
PLASTIK SDG 1 1 1
DISKON : (1)
HARGA JUAL : 35, 200
DISKON FRISIAN FLAG : (1, 300)
TOTAL : 33.900
TUNAI : 40, 000
KEMBALI : 6, 100`;
    const receipt = parseReceipt(text, TODAY);
    expect(receipt).toMatchObject({ amount: 33900, date: '2016-09-14', adjustment: -1301 });
    expect(receipt.items[0]).toEqual({ name: 'S/ROTI KRIM KEJU 72G', qty: 4, total: 18000 });
    expect(receipt.items).toHaveLength(5);
    expect(isComplete(receipt)).toBe(true);
    // Total salah baca dikoreksi oleh tunai dikurangi kembalian
    expect(parseReceipt(text.replace('33.900', '83.900'), TODAY).amount).toBe(33900);
  });

  it('tidak menganggap baris barang sebagai nama toko', () => {
    expect(parseReceipt('Beras 1 72.500 72.500\nTotal 72.500', TODAY).merchant).toBeUndefined();
  });

  it('menghitung pajak setelah subtotal', () => {
    const text = 'WARUNG ENAK\nNasi Goreng 2 20.000 40.000\nSubtotal 40.000\nPB1 4.000\nTotal 44.000';
    expect(isComplete(parseReceipt(text, TODAY))).toBe(true);
  });

  it('memilih hasil baca yang rinciannya cocok dengan totalnya', () => {
    const wrong = parseReceipt('TOKO ABADI\n12/12/2026\nBeras 1 72.500 72.500\nTotal 12.500', TODAY);
    const right = parseReceipt('TOKO ABADI\nBeras 1 72.500 72.500\nTotal 72.500', TODAY);
    expect(combineReceipts([wrong, right])).toMatchObject({ amount: 72500, date: '2026-12-12' });
  });
});
