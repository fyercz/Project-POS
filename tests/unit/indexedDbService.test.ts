import { describe, it, expect, beforeEach } from 'vitest';
import { IndexedDbService } from '../../src/utils/indexedDbService';
import type { SaleRecord, AttendanceRecord, TankStockHistoryEntry } from '../../src/types';

function makeHistoryEntry(id: string, overrides: Partial<TankStockHistoryEntry> = {}): TankStockHistoryEntry {
  return {
    id,
    tankId: 't1',
    timestamp: '2026-12-15 08:00:00',
    source: 'PENJUALAN',
    previousStockLiters: 3000,
    newStockLiters: 2950,
    deltaLiters: -50,
    description: 'Test',
    ...overrides,
  };
}

function makeSale(id: string, overrides: Partial<SaleRecord> = {}): SaleRecord {
  return {
    id, transactionDate: '2026-10-01', time: '10:00', shift: 'Shift 1 (05.30 - 13.30)',
    operatorName: 'Daslam', productId: 'p1', productName: 'Pertamax', literSold: 50,
    unitPrice: 15850, buyPriceSnapshot: 15046, totalRevenue: 792500, totalProfit: 40200,
    paymentCash: 792500, paymentQris: 0, paymentEdc: 0, actualCashInHand: 792500,
    cashDifference: 0, createdAt: 'x', ...overrides,
  } as SaleRecord;
}

function makeAttendance(id: string): AttendanceRecord {
  return {
    id, employeeId: 'e1', employeeName: 'Daslam', date: '2026-10-01',
    shift: 'Shift 1 (05.30 - 13.30)', status: 'HADIR', overtimeShifts: 0, createdAt: 'x',
  } as AttendanceRecord;
}

describe('IndexedDbService', () => {
  beforeEach(async () => {
    await IndexedDbService._resetForTest();
  });

  it('isAvailable() mengembalikan true saat IndexedDB bisa dipakai', async () => {
    expect(await IndexedDbService.isAvailable()).toBe(true);
  });

  it('getAllSales() kosong di awal (database baru)', async () => {
    expect(await IndexedDbService.getAllSales()).toEqual([]);
  });

  it('replaceAllSales() lalu getAllSales() mengembalikan persis data yang ditulis', async () => {
    const sales = [makeSale('s1'), makeSale('s2', { literSold: 80 })];
    await IndexedDbService.replaceAllSales(sales);
    const result = await IndexedDbService.getAllSales();
    expect(result).toHaveLength(2);
    expect(result.map((s) => s.id).sort()).toEqual(['s1', 's2']);
  });

  it('replaceAllSales() MENGGANTI TOTAL (bukan menambah) - panggilan kedua menghapus data lama', async () => {
    await IndexedDbService.replaceAllSales([makeSale('lama-1'), makeSale('lama-2')]);
    await IndexedDbService.replaceAllSales([makeSale('baru-1')]);
    const result = await IndexedDbService.getAllSales();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('baru-1');
  });

  it('replaceAllSales([]) mengosongkan store sepenuhnya (kasus hapus semua data)', async () => {
    await IndexedDbService.replaceAllSales([makeSale('s1')]);
    await IndexedDbService.replaceAllSales([]);
    expect(await IndexedDbService.getAllSales()).toEqual([]);
  });

  it('sales dan attendance disimpan di store TERPISAH - tidak saling bercampur', async () => {
    await IndexedDbService.replaceAllSales([makeSale('s1')]);
    await IndexedDbService.replaceAllAttendance([makeAttendance('a1'), makeAttendance('a2')]);
    expect(await IndexedDbService.getAllSales()).toHaveLength(1);
    expect(await IndexedDbService.getAllAttendance()).toHaveLength(2);
  });

  it('flag migrasi: false sebelum diset, true setelah setMigrated(true)', async () => {
    expect(await IndexedDbService.isMigrated()).toBe(false);
    await IndexedDbService.setMigrated(true);
    expect(await IndexedDbService.isMigrated()).toBe(true);
  });
});

describe('IndexedDbService - riwayat perubahan stok tangki (tankStockHistory)', () => {
  beforeEach(async () => {
    await IndexedDbService._resetForTest();
  });

  it('getAllTankStockHistory() kosong di awal', async () => {
    expect(await IndexedDbService.getAllTankStockHistory()).toEqual([]);
  });

  it('addTankStockHistoryEntry() MENAMBAH (append), tidak menghapus entri sebelumnya', async () => {
    await IndexedDbService.addTankStockHistoryEntry(makeHistoryEntry('h1'));
    await IndexedDbService.addTankStockHistoryEntry(makeHistoryEntry('h2'));
    const result = await IndexedDbService.getAllTankStockHistory();
    expect(result.map((e) => e.id).sort()).toEqual(['h1', 'h2']);
  });

  it('tankStockHistory disimpan di store TERPISAH dari sales - tidak saling bercampur', async () => {
    await IndexedDbService.replaceAllSales([makeSale('s1')]);
    await IndexedDbService.addTankStockHistoryEntry(makeHistoryEntry('h1'));
    expect(await IndexedDbService.getAllSales()).toHaveLength(1);
    expect(await IndexedDbService.getAllTankStockHistory()).toHaveLength(1);
  });

  it('replaceAllTankStockHistory() mengganti total (dipakai saat restore dari backup)', async () => {
    await IndexedDbService.addTankStockHistoryEntry(makeHistoryEntry('lama'));
    await IndexedDbService.replaceAllTankStockHistory([makeHistoryEntry('baru-dari-backup')]);
    const result = await IndexedDbService.getAllTankStockHistory();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('baru-dari-backup');
  });

  it('loadTankStockHistory() mengembalikan entries dari IndexedDB & usingIndexedDb true', async () => {
    await IndexedDbService.addTankStockHistoryEntry(makeHistoryEntry('h1'));
    const result = await IndexedDbService.loadTankStockHistory();
    expect(result.usingIndexedDb).toBe(true);
    expect(result.entries).toHaveLength(1);
  });
});

// Bug nyata yang mendasari migrasi ini: insiden "PENYIMPANAN PENUH" pengguna sungguhan -
// localStorage penuh krn volume sales+attendance terus membesar (tersinkron 1:1). Setiap test
// di sini memverifikasi migrasi SATU KALI dari localStorage ke IndexedDB aman dilakukan,
// termasuk skenario gagalnya - data lama di localStorage TIDAK PERNAH dihapus oleh fungsi ini
// sendiri (lihat catatan di loadSalesAndAttendance), jadi tidak ada cara migrasi ini
// menyebabkan kehilangan data walau terjadi kegagalan di tengah jalan.
describe('IndexedDbService.loadSalesAndAttendance - migrasi dari localStorage', () => {
  beforeEach(async () => {
    await IndexedDbService._resetForTest();
    localStorage.clear();
  });

  it('migrasi pertama kali: menyalin data localStorage ke IndexedDB & menandai selesai', async () => {
    localStorage.setItem('pertashop_sales_v5_fresh', JSON.stringify([makeSale('s1'), makeSale('s2')]));
    localStorage.setItem('pertashop_attendance_v5_fresh', JSON.stringify([makeAttendance('a1')]));

    const result = await IndexedDbService.loadSalesAndAttendance();

    expect(result.usingIndexedDb).toBe(true);
    expect(result.sales).toHaveLength(2);
    expect(result.attendance).toHaveLength(1);
    expect(await IndexedDbService.isMigrated()).toBe(true);
    // Data lama di localStorage TIDAK dihapus - tetap ada sbg jaring pengaman pasif
    expect(JSON.parse(localStorage.getItem('pertashop_sales_v5_fresh')!)).toHaveLength(2);
  });

  it('pemuatan KEDUA (sudah pernah migrasi): baca langsung dari IndexedDB, tidak migrasi ulang', async () => {
    localStorage.setItem('pertashop_sales_v5_fresh', JSON.stringify([makeSale('old-1')]));
    await IndexedDbService.loadSalesAndAttendance(); // migrasi pertama

    // Ubah data IndexedDB secara langsung (simulasikan penjualan baru yg sudah masuk ke IDB)
    await IndexedDbService.replaceAllSales([makeSale('old-1'), makeSale('baru-2')]);
    // localStorage SENGAJA dibiarkan basi (tidak diupdate) - meniru kondisi sungguhan setelah migrasi
    const result = await IndexedDbService.loadSalesAndAttendance();

    expect(result.usingIndexedDb).toBe(true);
    expect(result.sales).toHaveLength(2); // dari IndexedDB, BUKAN dari localStorage yang basi (1)
  });

  it('array kosong (pertashop baru, belum ada transaksi sama sekali) tetap aman dimigrasi', async () => {
    const result = await IndexedDbService.loadSalesAndAttendance();
    expect(result.usingIndexedDb).toBe(true);
    expect(result.sales).toEqual([]);
    expect(result.attendance).toEqual([]);
  });
});
