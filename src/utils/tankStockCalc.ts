/**
 * Diekstrak dari App.tsx (processMonthlyBatches) sebagai fungsi murni kecil yang bisa diuji
 * unit secara permanen - BUKAN cuma diverifikasi manual sekali lewat browser.
 *
 * Bug nyata yang mendasari ini (dilaporkan pengguna): setelah impor 44 bulan data historis,
 * stok tangki "menyangkut" tepat di kapasitas tangki (3.500 L = 100%, 0 L ruang kosong). Akar
 * masalahnya: kode lama menjumlahkan perubahan SEMUA bulan jadi satu angka dulu, baru dibatasi
 * ke [0, kapasitas] SEKALI di akhir. Untuk tangki kecil dgn throughput bulanan tinggi (mis.
 * 3,5 KL tapi jual 6.000-9.000 L/bulan), jumlah kumulatif 44 bulan PASTI jauh melebihi
 * kapasitas - hasilnya selalu mentok tepat di kapasitas, kehilangan semua makna.
 *
 * Fungsi ini menghitung PROGRESIF: setiap bulan dibatasi [0, kapasitas] SENDIRI-SENDIRI
 * sebelum lanjut ke bulan berikutnya - persis seperti tangki fisik sungguhan yang tidak
 * mungkin melebihi kapasitas atau negatif di titik waktu manapun, bukan cuma di akhir.
 */

export interface MonthlyTankChange {
  /** 'FULL_MUTATION': DO menambah & penjualan+losses mengurangi. 'LOSSES_ONLY': hanya losses
   * yang mengurangi (penjualan/DO tidak memengaruhi stok tercatat). 'NONE': bulan ini tidak
   * memengaruhi stok tangki sama sekali (dilewati). */
  mode: 'FULL_MUTATION' | 'LOSSES_ONLY' | 'NONE';
  totalDOLiters: number;
  totalLitersSold: number;
  lossLiters: number;
}

export function calculateProgressiveTankStock(
  startingStockLiters: number,
  totalCapacityLiters: number,
  monthlyChanges: MonthlyTankChange[]
): number {
  let runningStock = startingStockLiters;
  for (const change of monthlyChanges) {
    if (change.mode === 'FULL_MUTATION') {
      const monthChange = change.totalDOLiters - change.totalLitersSold - change.lossLiters;
      runningStock = Math.min(totalCapacityLiters, Math.max(0, runningStock + monthChange));
    } else if (change.mode === 'LOSSES_ONLY') {
      runningStock = Math.min(totalCapacityLiters, Math.max(0, runningStock - change.lossLiters));
    }
    // 'NONE': runningStock tidak berubah, lanjut ke bulan berikutnya
  }
  return runningStock;
}
