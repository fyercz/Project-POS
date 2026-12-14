import type { Dispatch, SetStateAction } from 'react';
import { TankStockChangeSource, TankStockHistoryEntry } from '../types';
import { buildTankStockHistoryEntry, shouldLogTankStockChange } from './tankStockHistory';
import { IndexedDbService } from './indexedDbService';

/**
 * Factory React-aware yang dipakai App.tsx (dan diteruskan ke hook lain seperti
 * useSoundingLogic.ts) untuk mencatat SATU entri riwayat setiap kali tank.currentStockLiters
 * berubah. Dipisah dari src/utils/tankStockHistory.ts (yang murni kalkulasi, tanpa state/efek
 * samping) supaya logika murninya tetap mudah diuji terpisah dari pengkabelan React/IndexedDB.
 */

export interface LogTankStockChangeParams {
  source: TankStockChangeSource;
  sourceReferenceId?: string;
  previousStockLiters: number;
  newStockLiters: number;
  description: string;
}

export type LogTankStockChange = (params: LogTankStockChangeParams) => void;

export function createTankStockLogger(
  getTankId: () => string,
  setTankStockHistory: Dispatch<SetStateAction<TankStockHistoryEntry[]>>
): LogTankStockChange {
  return (params) => {
    // Lewati perubahan yang sebenarnya nol (mis. resync yang ternyata tidak mengubah apa pun) -
    // mencegah entri riwayat kosong/tidak informatif yang hanya menambah noise.
    if (!shouldLogTankStockChange(params.previousStockLiters, params.newStockLiters)) return;

    const entry = buildTankStockHistoryEntry({ tankId: getTankId(), ...params });
    setTankStockHistory((prev) => [entry, ...prev]);
    // Tulis ke IndexedDB best-effort (append, bukan replace-all - lihat catatan di
    // indexedDbService.ts). Gagal menulis TIDAK BOLEH menggagalkan aksi pengguna yang sedang
    // berjalan (penjualan/sounding/DO tetap harus tersimpan walau riwayatnya gagal dicatat) -
    // karena itu errornya hanya dilog, bukan dilempar ulang.
    IndexedDbService.addTankStockHistoryEntry(entry).catch((err) =>
      console.error('Gagal menyimpan riwayat perubahan stok tangki ke IndexedDB:', err)
    );
  };
}
