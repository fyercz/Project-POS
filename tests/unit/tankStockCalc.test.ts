import { describe, it, expect } from 'vitest';
import { calculateProgressiveTankStock, MonthlyTankChange } from '../../src/utils/tankStockCalc';

describe('calculateProgressiveTankStock', () => {
  it('tanpa perubahan (array kosong) - stok tetap sama dgn awal', () => {
    expect(calculateProgressiveTankStock(2000, 5000, [])).toBe(2000);
  });

  it('satu bulan FULL_MUTATION sederhana: DO masuk, penjualan+losses keluar', () => {
    const changes: MonthlyTankChange[] = [
      { mode: 'FULL_MUTATION', totalDOLiters: 2000, totalLitersSold: 1500, lossLiters: 10 },
    ];
    // 2000 (awal) + 2000 (DO) - 1500 (jual) - 10 (losses) = 2490
    expect(calculateProgressiveTankStock(2000, 5000, changes)).toBe(2490);
  });

  it('LOSSES_ONLY: hanya losses mengurangi, DO/penjualan tidak berpengaruh', () => {
    const changes: MonthlyTankChange[] = [
      { mode: 'LOSSES_ONLY', totalDOLiters: 99999, totalLitersSold: 99999, lossLiters: 50 },
    ];
    expect(calculateProgressiveTankStock(2000, 5000, changes)).toBe(1950);
  });

  it("mode 'NONE' - bulan itu tidak memengaruhi stok sama sekali", () => {
    const changes: MonthlyTankChange[] = [
      { mode: 'NONE', totalDOLiters: 99999, totalLitersSold: 99999, lossLiters: 99999 },
    ];
    expect(calculateProgressiveTankStock(2000, 5000, changes)).toBe(2000);
  });

  it('dibatasi ke kapasitas di TENGAH urutan, bukan cuma di akhir (kasus inti bug)', () => {
    // Bulan 1: DO besar mendorong stok MELEBIHI kapasitas -> harus dibatasi ke kapasitas (1000)
    // SEBELUM lanjut ke bulan 2, bukan dibiarkan "utang" lebih dari kapasitas yg baru
    // dipotong belakangan.
    const changes: MonthlyTankChange[] = [
      { mode: 'FULL_MUTATION', totalDOLiters: 5000, totalLitersSold: 0, lossLiters: 0 }, // -> clamp ke 1000
      { mode: 'FULL_MUTATION', totalDOLiters: 0, totalLitersSold: 300, lossLiters: 0 }, // 1000 - 300 = 700
    ];
    expect(calculateProgressiveTankStock(0, 1000, changes)).toBe(700);
  });

  it('dibatasi ke 0 (tidak pernah negatif) kalau penjualan+losses melebihi stok tersedia', () => {
    const changes: MonthlyTankChange[] = [
      { mode: 'FULL_MUTATION', totalDOLiters: 0, totalLitersSold: 5000, lossLiters: 0 },
    ];
    expect(calculateProgressiveTankStock(100, 1000, changes)).toBe(0);
  });

  it('REGRESI BUG NYATA: tangki kecil (3,5 KL) dgn DO & penjualan naik-turun silih berganti selama 44 bulan TIDAK boleh mentok tepat di kapasitas', () => {
    // Pola naik-turun (DO lebih besar di bulan genap, penjualan lebih besar di bulan ganjil) -
    // meniru fluktuasi riil, BUKAN pola "DO selalu lebih besar dari penjualan" yang secara sah
    // memang akan berakhir di kapasitas berapa pun metode hitungnya (bukan bug kalau begitu).
    const changes: MonthlyTankChange[] = Array.from({ length: 44 }, (_, i) => ({
      mode: 'FULL_MUTATION' as const,
      totalDOLiters: i % 2 === 0 ? 14000 : 12000,
      totalLitersSold: i % 2 === 0 ? 11000 : 14500,
      lossLiters: 20 + (i % 3) * 15,
    }));
    const result = calculateProgressiveTankStock(2000, 3500, changes);
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThanOrEqual(3500);
    // Dgn hitungan LAMA (jumlah 44 bulan dulu baru dibatasi sekali), pola di atas menghasilkan
    // net change kumulatif yang jauh positif -> SELALU mentok persis 3500 brp pun stok awalnya.
    // Dgn hitungan BARU (progresif), hasilnya bergantung urutan naik-turun bulanan - TIDAK mentok.
    expect(result).not.toBe(3500);
  });
});
