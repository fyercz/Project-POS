import { describe, it, expect } from 'vitest';
import {
  buildTankStockHistoryEntry,
  shouldLogTankStockChange,
  TANK_STOCK_HISTORY_MIN_DELTA_LITERS,
  TANK_STOCK_CHANGE_SOURCE_LABELS,
} from '../../src/utils/tankStockHistory';

describe('buildTankStockHistoryEntry', () => {
  it('menghitung deltaLiters dari selisih stok baru dan lama (bisa negatif)', () => {
    const entry = buildTankStockHistoryEntry({
      tankId: 't1',
      source: 'PENJUALAN',
      previousStockLiters: 3000,
      newStockLiters: 2950,
      description: 'Test',
      timestamp: '2026-12-15 08:00:00',
      idSuffix: 'fixed',
    });
    expect(entry.deltaLiters).toBe(-50);
    expect(entry.previousStockLiters).toBe(3000);
    expect(entry.newStockLiters).toBe(2950);
    expect(entry.tankId).toBe('t1');
    expect(entry.source).toBe('PENJUALAN');
    expect(entry.timestamp).toBe('2026-12-15 08:00:00');
    expect(entry.id).toContain('fixed');
  });

  it('deltaLiters POSITIF untuk penambahan stok (mis. penerimaan DO)', () => {
    const entry = buildTankStockHistoryEntry({
      tankId: 't1',
      source: 'PENERIMAAN_DO',
      previousStockLiters: 1000,
      newStockLiters: 3000,
      description: 'DO masuk 2000L',
    });
    expect(entry.deltaLiters).toBe(2000);
  });

  it('menyertakan sourceReferenceId bila diberikan, undefined bila tidak', () => {
    const withRef = buildTankStockHistoryEntry({
      tankId: 't1',
      source: 'HAPUS_PENJUALAN',
      sourceReferenceId: 'sale-123',
      previousStockLiters: 100,
      newStockLiters: 150,
      description: 'Test',
    });
    expect(withRef.sourceReferenceId).toBe('sale-123');

    const withoutRef = buildTankStockHistoryEntry({
      tankId: 't1',
      source: 'PROFIL_TANGKI',
      previousStockLiters: 100,
      newStockLiters: 100,
      description: 'Test',
    });
    expect(withoutRef.sourceReferenceId).toBeUndefined();
  });

  it('setiap id entri unik walau dipanggil berkali-kali secara beruntun', () => {
    const entries = Array.from({ length: 20 }, () =>
      buildTankStockHistoryEntry({
        tankId: 't1',
        source: 'SOUNDING',
        previousStockLiters: 100,
        newStockLiters: 90,
        description: 'Test',
      })
    );
    const ids = new Set(entries.map((e) => e.id));
    expect(ids.size).toBe(20);
  });
});

describe('shouldLogTankStockChange', () => {
  it('true untuk perubahan nyata', () => {
    expect(shouldLogTankStockChange(1000, 950)).toBe(true);
    expect(shouldLogTankStockChange(1000, 1000.5)).toBe(true);
  });

  it('false untuk stok yang benar-benar sama persis', () => {
    expect(shouldLogTankStockChange(1000, 1000)).toBe(false);
  });

  it('false untuk selisih di bawah ambang (noise floating-point)', () => {
    expect(shouldLogTankStockChange(1000, 1000 + TANK_STOCK_HISTORY_MIN_DELTA_LITERS / 2)).toBe(false);
  });
});

describe('TANK_STOCK_CHANGE_SOURCE_LABELS', () => {
  it('punya label untuk SEMUA kemungkinan source (tidak ada yang terlewat)', () => {
    const sources: Array<keyof typeof TANK_STOCK_CHANGE_SOURCE_LABELS> = [
      'PENJUALAN',
      'HAPUS_PENJUALAN',
      'PENERIMAAN_DO',
      'BATAL_PENERIMAAN_DO',
      'SOUNDING',
      'IMPOR_PENJUALAN',
      'IMPOR_BATCH_HISTORIS',
      'PENYESUAIAN_MANUAL',
      'PROFIL_TANGKI',
      'PEMULIHAN_BACKUP',
    ];
    sources.forEach((s) => {
      expect(TANK_STOCK_CHANGE_SOURCE_LABELS[s]).toBeTruthy();
    });
  });
});
