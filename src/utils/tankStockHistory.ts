import { TankStockChangeSource, TankStockHistoryEntry } from '../types';

/**
 * Riwayat perubahan volume tangki yang bisa dilacak sumbernya - diminta pengguna setelah dua
 * laporan bug berturut-turut soal stok sounding yang "nyangkut"/tidak kembali ke asal (lihat
 * commit a156d59 & 87baeec): tanpa jejak audit, setiap anomali stok harus ditelusuri manual
 * lewat kode. Dengan ini, SETIAP perubahan tank.currentStockLiters dicatat satu entri lewat
 * logTankStockChange (App.tsx) yang memanggil buildTankStockHistoryEntry di sini.
 */

export interface BuildTankStockHistoryEntryParams {
  tankId: string;
  source: TankStockChangeSource;
  sourceReferenceId?: string;
  previousStockLiters: number;
  newStockLiters: number;
  description: string;
  /** Override waktu pencatatan (dipakai test). Default: waktu saat ini. */
  timestamp?: string;
  /** Override pembuat id unik (dipakai test supaya deterministik). Default: random+timestamp. */
  idSuffix?: string;
}

function formatTimestampNow(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(
    now.getMinutes()
  )}:${pad(now.getSeconds())}`;
}

export function buildTankStockHistoryEntry(params: BuildTankStockHistoryEntryParams): TankStockHistoryEntry {
  const {
    tankId,
    source,
    sourceReferenceId,
    previousStockLiters,
    newStockLiters,
    description,
    timestamp,
    idSuffix,
  } = params;

  return {
    id: `tsh-${Date.now()}-${idSuffix ?? Math.random().toString(36).slice(2, 8)}`,
    tankId,
    timestamp: timestamp ?? formatTimestampNow(),
    source,
    sourceReferenceId,
    previousStockLiters,
    newStockLiters,
    deltaLiters: newStockLiters - previousStockLiters,
    description,
  };
}

/** Ambang minimal perubahan liter yang dianggap "nyata" dan layak dicatat - mencegah entri
 * sampah dari pembulatan floating-point (mis. selisih 1e-10 L akibat operasi matematis). */
export const TANK_STOCK_HISTORY_MIN_DELTA_LITERS = 0.01;

export function shouldLogTankStockChange(previousStockLiters: number, newStockLiters: number): boolean {
  return Math.abs(newStockLiters - previousStockLiters) >= TANK_STOCK_HISTORY_MIN_DELTA_LITERS;
}

export const TANK_STOCK_CHANGE_SOURCE_LABELS: Record<TankStockChangeSource, string> = {
  PENJUALAN: 'Transaksi Penjualan',
  HAPUS_PENJUALAN: 'Penjualan Dihapus',
  PENERIMAAN_DO: 'Penerimaan DO Pertamina',
  BATAL_PENERIMAAN_DO: 'Pembatalan Penerimaan DO',
  SOUNDING: 'Sounding Tangki',
  IMPOR_PENJUALAN: 'Import Data Penjualan',
  IMPOR_BATCH_HISTORIS: 'Import Rekap Historis',
  PENYESUAIAN_MANUAL: 'Penyesuaian Manual',
  PROFIL_TANGKI: 'Pengaturan Profil Tangki',
  PEMULIHAN_BACKUP: 'Pemulihan Backup',
};
