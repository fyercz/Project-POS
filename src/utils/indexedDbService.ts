import { openDB, IDBPDatabase } from 'idb';
import { SaleRecord, AttendanceRecord, TankStockHistoryEntry } from '../types';
import { StorageService } from './storage';

/**
 * Migrasi parsial ke IndexedDB - awalnya HANYA untuk `sales` dan `attendance`, dua tabel yang
 * paling cepat membesar (tersinkron 1:1 - tiap penjualan otomatis membuat 1 catatan absensi) dan
 * jadi penyebab utama insiden nyata "PENYIMPANAN PENUH" yang pernah dialami pengguna. Tabel lain
 * (purchases, expenses, employees, dll - volumenya jauh lebih kecil) TETAP di localStorage;
 * lihat docs/REKOMENDASI_ARSITEKTUR.md untuk alasan memilih migrasi PARSIAL, bukan penuh.
 *
 * `tankStockHistory` (riwayat perubahan volume tangki) ditambahkan di DB_VERSION 2 dengan
 * profil risiko kuota YANG SAMA PERSIS seperti sales/attendance - SATU entri ditulis setiap kali
 * stok tangki berubah, yang berarti kira-kira sama seringnya dengan `sales` itu sendiri (tiap
 * transaksi penjualan, tiap sounding, tiap DO). Tidak ada migrasi dari localStorage untuk store
 * ini karena ia memang BARU, tidak pernah ada datanya di localStorage.
 *
 * IndexedDB jauh lebih longgar kuotanya (biasanya puluhan-ratusan MB, tergantung browser,
 * apalagi setelah `navigator.storage.persist()` - sudah dipanggil lewat
 * StorageService.requestPersistentStorage() di kode yang sudah ada).
 */

const DB_NAME = 'pertashop_idb_v1';
const DB_VERSION = 2;
const STORE_SALES = 'sales';
const STORE_ATTENDANCE = 'attendance';
const STORE_TANK_STOCK_HISTORY = 'tankStockHistory';
const STORE_META = 'meta';
const MIGRATION_FLAG_KEY = 'sales_attendance_migrated_from_localstorage';

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_SALES)) {
          db.createObjectStore(STORE_SALES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_ATTENDANCE)) {
          db.createObjectStore(STORE_ATTENDANCE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_TANK_STOCK_HISTORY)) {
          db.createObjectStore(STORE_TANK_STOCK_HISTORY, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
      },
    });
  }
  return dbPromise;
}

export const IndexedDbService = {
  /** Cek apakah IndexedDB sudah tersedia sama sekali di browser ini (mis. mode private/incognito
   * sangat ketat di beberapa browser bisa menolaknya). Dipanggil SEBELUM mencoba apa pun lain -
   * kalau false, seluruh app HARUS tetap jalan 100% di localStorage seperti sebelumnya, bukan
   * crash. */
  async isAvailable(): Promise<boolean> {
    if (typeof indexedDB === 'undefined') return false;
    try {
      await getDb();
      return true;
    } catch {
      return false;
    }
  },

  async getAllSales(): Promise<SaleRecord[]> {
    const db = await getDb();
    return db.getAll(STORE_SALES);
  },

  async getAllAttendance(): Promise<AttendanceRecord[]> {
    const db = await getDb();
    return db.getAll(STORE_ATTENDANCE);
  },

  /** Ganti SELURUH isi store dgn array yang diberikan (replace penuh, bukan merge) - meniru
   * perilaku StorageService.setSales/setAttendance yang sudah ada (selalu menulis array utuh,
   * bukan per-record), supaya pola pemakaian di App.tsx tidak perlu berubah drastis. */
  async replaceAllSales(records: SaleRecord[]): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(STORE_SALES, 'readwrite');
    await tx.store.clear();
    await Promise.all(records.map((r) => tx.store.put(r)));
    await tx.done;
  },

  async replaceAllAttendance(records: AttendanceRecord[]): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(STORE_ATTENDANCE, 'readwrite');
    await tx.store.clear();
    await Promise.all(records.map((r) => tx.store.put(r)));
    await tx.done;
  },

  async getAllTankStockHistory(): Promise<TankStockHistoryEntry[]> {
    const db = await getDb();
    return db.getAll(STORE_TANK_STOCK_HISTORY);
  },

  /** Tambah SATU entri riwayat (append), BUKAN replace-all seperti sales/attendance - riwayat ini
   * murni tumbuh (append-only), jadi tidak perlu clear+put-all tiap kali (biaya O(n) yang makin
   * mahal seiring entrinya bertambah banyak, berbeda dari sales/attendance yang memang sering
   * diedit/dihapus di tengah). */
  async addTankStockHistoryEntry(entry: TankStockHistoryEntry): Promise<void> {
    const db = await getDb();
    await db.put(STORE_TANK_STOCK_HISTORY, entry);
  },

  /** Replace penuh - dipakai utk pemulihan dari backup (restore) & reset total aplikasi saja. */
  async replaceAllTankStockHistory(records: TankStockHistoryEntry[]): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(STORE_TANK_STOCK_HISTORY, 'readwrite');
    await tx.store.clear();
    await Promise.all(records.map((r) => tx.store.put(r)));
    await tx.done;
  },

  async isMigrated(): Promise<boolean> {
    const db = await getDb();
    const flag = await db.get(STORE_META, MIGRATION_FLAG_KEY);
    return flag === true;
  },

  async setMigrated(value: boolean): Promise<void> {
    const db = await getDb();
    await db.put(STORE_META, value, MIGRATION_FLAG_KEY);
  },

  /** HANYA untuk kebutuhan test - reset seluruh database ke kondisi kosong. */
  async _resetForTest(): Promise<void> {
    const db = await getDb();
    await db.clear(STORE_SALES);
    await db.clear(STORE_ATTENDANCE);
    await db.clear(STORE_TANK_STOCK_HISTORY);
    await db.clear(STORE_META);
  },

  /** Titik masuk saat aplikasi dibuka untuk riwayat stok tangki - jauh lebih sederhana dari
   * loadSalesAndAttendance karena TIDAK ADA migrasi (store ini memang baru, tidak ada data lama
   * di localStorage). Mengembalikan array kosong (bukan melempar error) bila IndexedDB tidak
   * tersedia sama sekali di browser ini - riwayat tetap jalan murni di memori untuk sesi ini. */
  async loadTankStockHistory(): Promise<{ entries: TankStockHistoryEntry[]; usingIndexedDb: boolean }> {
    const available = await IndexedDbService.isAvailable();
    if (!available) return { entries: [], usingIndexedDb: false };
    try {
      return { entries: await IndexedDbService.getAllTankStockHistory(), usingIndexedDb: true };
    } catch (err) {
      console.error('Gagal memuat riwayat stok tangki dari IndexedDB:', err);
      return { entries: [], usingIndexedDb: false };
    }
  },

  /**
   * Titik masuk TUNGGAL yang dipanggil App.tsx saat aplikasi dibuka. Menentukan dari mana
   * `sales`/`attendance` harus dibaca kali ini, dan memastikan migrasi SATU KALI dari
   * localStorage ke IndexedDB berjalan aman kalau belum pernah dilakukan.
   *
   * SENGAJA TIDAK menghapus data lama di localStorage setelah migrasi berhasil - dibiarkan
   * sebagai jaring pengaman pasif (lihat docs/REKOMENDASI_ARSITEKTUR.md). Penghapusan aktif
   * data localStorage lama adalah langkah TERPISAH & eksplisit (tombol tersendiri), bukan
   * bagian dari migrasi otomatis ini - supaya migrasi ini sendiri tetap murni "salin", tidak
   * pernah "pindah-lalu-hapus" dalam satu langkah yang sama.
   *
   * Kalau IndexedDB TIDAK tersedia sama sekali di browser ini (mis. mode privat yg sangat
   * ketat), atau migrasi/verifikasi gagal, HARUS tetap mengembalikan data dari localStorage
   * via StorageService seperti sebelum migrasi ini ada - aplikasi tidak boleh berhenti
   * berfungsi hanya karena IndexedDB bermasalah.
   */
  async loadSalesAndAttendance(): Promise<{
    sales: SaleRecord[];
    attendance: AttendanceRecord[];
    usingIndexedDb: boolean;
  }> {
    const available = await IndexedDbService.isAvailable();
    if (!available) {
      return { sales: StorageService.getSales(), attendance: StorageService.getAttendance(), usingIndexedDb: false };
    }

    const alreadyMigrated = await IndexedDbService.isMigrated();
    if (alreadyMigrated) {
      return {
        sales: await IndexedDbService.getAllSales(),
        attendance: await IndexedDbService.getAllAttendance(),
        usingIndexedDb: true,
      };
    }

    // Migrasi pertama kali: salin dari localStorage (sumber lama) ke IndexedDB, lalu VERIFIKASI
    // dgn membaca ulang sebelum menandai migrasi selesai - kalau verifikasi gagal, JANGAN
    // tandai migrasi selesai, dan tetap pakai data localStorage utk sesi ini (aman dicoba lagi
    // di pemuatan berikutnya).
    const localSales = StorageService.getSales();
    const localAttendance = StorageService.getAttendance();
    try {
      await IndexedDbService.replaceAllSales(localSales);
      await IndexedDbService.replaceAllAttendance(localAttendance);
      const verifySales = await IndexedDbService.getAllSales();
      const verifyAttendance = await IndexedDbService.getAllAttendance();
      if (verifySales.length === localSales.length && verifyAttendance.length === localAttendance.length) {
        await IndexedDbService.setMigrated(true);
        return { sales: verifySales, attendance: verifyAttendance, usingIndexedDb: true };
      }
      console.error('Verifikasi migrasi IndexedDB gagal (jumlah data tidak cocok) - tetap pakai localStorage sesi ini.');
    } catch (err) {
      console.error('Migrasi ke IndexedDB gagal, tetap pakai localStorage sesi ini.', err);
    }
    return { sales: localSales, attendance: localAttendance, usingIndexedDb: false };
  },
};
