import { describe, it, expect, vi } from 'vitest';
import { useSoundingLogic } from '../../src/hooks/useSoundingLogic';
import type { SoundingRecord, TankConfig, SaleRecord } from '../../src/types';

// Diekstrak dari App.tsx - domain Sounding adalah yang PALING TERJALIN dari 3 domain yang
// dipindah (lihat docs/REKOMENDASI_ARSITEKTUR.md). Setiap test merepresentasikan efek samping
// lintas-domain yang sudah diverifikasi manual di browser sebelum diekstrak.

const tank: TankConfig = {
  tankId: 't1',
  tankName: 'Tangki 1',
  productId: 'prod-pertamax-92',
  totalCapacityLiters: 5000,
  currentStockLiters: 3000,
  deadStockLiters: 300,
  warningThresholdLiters: 1200,
  criticalThresholdLiters: 600,
};

function makeSounding(overrides: Partial<SoundingRecord> = {}): SoundingRecord {
  return {
    id: 'snd1',
    date: '2026-10-15',
    time: '19:00',
    operatorName: 'Daslam',
    stickDipCm: 142,
    calculatedLiters: 2950,
    systemStockLiters: 3000,
    varianceLiters: -50,
    waterBottomCm: 0,
    ...overrides,
  };
}

function setup(overrides: Partial<Parameters<typeof useSoundingLogic>[0]> = {}) {
  const setSoundings = vi.fn();
  const setTank = vi.fn();
  const setSales = vi.fn();
  const setExpenses = vi.fn();
  const setEditingSounding = vi.fn();
  const setIsSoundingModalOpen = vi.fn();
  const setConfirmConfig = vi.fn();
  const logTankStockChange = vi.fn();
  const hook = useSoundingLogic({
    soundings: [],
    setSoundings,
    tank,
    setTank,
    sales: [],
    setSales,
    setExpenses,
    products: [],
    priceHistory: [],
    editingSounding: null,
    setEditingSounding,
    setIsSoundingModalOpen,
    setConfirmConfig,
    logTankStockChange,
    ...overrides,
  });
  return { hook, setSoundings, setTank, setSales, setExpenses, setEditingSounding, setConfirmConfig, logTankStockChange };
}

describe('useSoundingLogic', () => {
  describe('handleSaveSounding', () => {
    it('sounding BARU dan TERBARU (tidak ada sounding lain) langsung memperbarui stok tangki DAN mencatat riwayat perubahannya', () => {
      const { hook, setTank, logTankStockChange } = setup({ soundings: [] });
      hook.handleSaveSounding(makeSounding(), 2950);
      expect(setTank).toHaveBeenCalled();
      const updater = setTank.mock.calls[0][0];
      const result = updater(tank);
      expect(result.currentStockLiters).toBe(2950);

      expect(logTankStockChange).toHaveBeenCalledWith(
        expect.objectContaining({
          source: 'SOUNDING',
          previousStockLiters: 3000, // tank fixture
          newStockLiters: 2950,
        })
      );
    });

    it('mengedit sounding LAMA (bukan yang terbaru) TIDAK menimpa stok tangki saat ini', () => {
      // Regresi: dulu mengedit sounding lama bisa menimpa stok yang sudah berubah akibat
      // transaksi SESUDAHNYA - lihat ARCHITECTURE.md aturan bisnis #3.
      const oldSounding = makeSounding({ id: 'snd-old', date: '2026-10-10', time: '10:00' });
      const newerSounding = makeSounding({ id: 'snd-newer', date: '2026-10-15', time: '19:00' });
      const { hook, setTank } = setup({
        soundings: [newerSounding, oldSounding],
        editingSounding: oldSounding,
      });
      hook.handleSaveSounding({ ...oldSounding, calculatedLiters: 9999 }, 9999, 'snd-old');
      expect(setTank).not.toHaveBeenCalled();
    });

    it('mengedit sounding yang SEBELUMNYA jadi sumber tera terakhir tangki, lalu tanggalnya diundurkan sehingga bukan lagi yang terbaru, menyinkronkan ulang tangki ke sounding yang kini benar-benar terbaru', () => {
      // Bug: dulu hanya cabang `if (isLatest)` yang pernah memanggil setTank. Begitu hasil
      // edit membuat record TIDAK lagi terbaru (mis. tanggal dikoreksi mundur), cabang else
      // tidak berbuat apa-apa - padahal tank.lastSoundingDate/Liters sebelumnya bersumber dari
      // versi LAMA record ini, sehingga tetap nyangkut ke data yang sudah tidak berlaku.
      const otherNewer = makeSounding({ id: 'snd-other', date: '2026-10-20', time: '08:00', calculatedLiters: 3100 });
      const edited = makeSounding({ id: 'snd-edit', date: '2026-10-15', time: '19:00', calculatedLiters: 2950 });
      const tankSyncedToEdited: TankConfig = {
        ...tank,
        currentStockLiters: 2950,
        lastSoundingDate: '2026-10-15',
        lastSoundingLiters: 2950,
      };
      const { hook, setTank, logTankStockChange } = setup({
        soundings: [otherNewer, edited],
        editingSounding: edited,
        tank: tankSyncedToEdited,
      });
      // Pengguna mengoreksi tanggal sounding ini mundur ke 2026-10-05 (bukan lagi yang terbaru)
      hook.handleSaveSounding({ ...edited, date: '2026-10-05' }, 2950, 'snd-edit');

      expect(setTank).toHaveBeenCalled();
      const updater = setTank.mock.calls[0][0];
      const result = updater(tankSyncedToEdited);
      expect(result.lastSoundingDate).toBe('2026-10-20');
      expect(result.lastSoundingLiters).toBe(3100);
      expect(result.currentStockLiters).toBe(3100);

      expect(logTankStockChange).toHaveBeenCalledWith(
        expect.objectContaining({
          source: 'SOUNDING',
          sourceReferenceId: 'snd-edit',
          previousStockLiters: 2950,
          newStockLiters: 3100,
        })
      );
    });

    it('mempertahankan varianceExpenseExcluded saat mengedit sounding yang sudah ditandai', () => {
      const existing = makeSounding({ varianceExpenseExcluded: true });
      const { hook, setSoundings } = setup({ soundings: [existing], editingSounding: existing });
      hook.handleSaveSounding({ ...existing, notes: 'diperbarui' }, 2950, 'snd1');
      const result: SoundingRecord[] = setSoundings.mock.calls[0][0];
      expect(result[0].varianceExpenseExcluded).toBe(true);
    });

    // Audit pembatas input (diminta pengguna: "apakah terdapat pembatas untuk mencegah agar data
    // yang diinput tidak melewati batas... tidak kurang dari 0 dan tidak lebih dari [kapasitas]").
    // Klem di SoundingLogModal.tsx/SalesEntryModal.tsx sudah menutup celah di sisi form, tapi hook
    // ini WAJIB punya klem pertahanan sendiri (defense-in-depth) - tank fixture berkapasitas 5000 L.
    it('mengklem newStockLiters yang MELEBIHI kapasitas tangki (mis. data lama/bypass UI) ke batas atas', () => {
      const { hook, setTank, logTankStockChange } = setup({ soundings: [] });
      hook.handleSaveSounding(makeSounding({ calculatedLiters: 9999 }), 9999);
      const updater = setTank.mock.calls[0][0];
      const result = updater(tank);
      expect(result.currentStockLiters).toBe(5000);
      expect(logTankStockChange).toHaveBeenCalledWith(
        expect.objectContaining({ newStockLiters: 5000 })
      );
    });

    it('mengklem newStockLiters yang NEGATIF (mis. data lama/bypass UI) ke batas bawah 0', () => {
      const { hook, setTank, logTankStockChange } = setup({ soundings: [] });
      hook.handleSaveSounding(makeSounding({ calculatedLiters: -50 }), -50);
      const updater = setTank.mock.calls[0][0];
      const result = updater(tank);
      expect(result.currentStockLiters).toBe(0);
      expect(logTankStockChange).toHaveBeenCalledWith(
        expect.objectContaining({ newStockLiters: 0 })
      );
    });

    it('mengklem newStockLiters saat MENGEDIT sounding terbaru, bukan cuma saat membuat baru', () => {
      const existing = makeSounding();
      const { hook, setTank } = setup({ soundings: [existing], editingSounding: existing });
      hook.handleSaveSounding({ ...existing, calculatedLiters: 6000 }, 6000, 'snd1');
      const updater = setTank.mock.calls[0][0];
      const result = updater(tank);
      expect(result.currentStockLiters).toBe(5000);
    });
  });

  describe('handleDeleteSounding', () => {
    it('menghapus sounding DAN beban pembukuan otomatis yang terkait', () => {
      const { hook, setSoundings, setExpenses } = setup({ soundings: [makeSounding()] });
      hook.handleDeleteSounding('snd1');
      const soundingsResult: SoundingRecord[] = setSoundings.mock.calls[0][0];
      expect(soundingsResult).toHaveLength(0);
      const expensesUpdater = setExpenses.mock.calls[0][0];
      const expensesResult = expensesUpdater([
        { id: 'exp1', sourceReferenceId: 'snd1' } as any,
        { id: 'exp2', sourceReferenceId: 'snd-lain' } as any,
      ]);
      expect(expensesResult).toHaveLength(1);
      expect(expensesResult[0].id).toBe('exp2');
    });

    // Bug dilaporkan pengguna (ronde 1): "ketika data sounding stik dihapus atau diedit maka
    // history stok total tidak berubah" - handleDeleteSounding dulu TIDAK PERNAH memanggil
    // setTank sama sekali.
    //
    // Bug dilaporkan pengguna (ronde 2, setelah perbaikan ronde 1): "ketika dihapus hasil
    // sticknya, stocknya tidak kembali ke asal" - perbaikan ronde 1 memang sudah memanggil
    // setTank, TAPI salah pakai acuan: mengembalikan stok ke calculatedLiters sounding LAIN yang
    // lebih LAMA (snd-old, 2800), padahal itu NILAI USANG yang tidak memperhitungkan
    // penjualan/DO yang terjadi di antara snd-old dan snd-latest. Acuan yang benar adalah
    // systemStockLiters milik snd-latest SENDIRI (3100 di sini, sengaja dibuat beda dari semua
    // angka lain di test ini supaya jelas angka mana yang benar-benar dipakai).
    it('menghapus sounding yang menjadi SUMBER tera terakhir tangki: metadata tera ikut ke sounding LAMA yang tersisa, TAPI nilai stok kembali ke systemStockLiters milik sounding yang dihapus (asalnya), BUKAN ke calculatedLiters sounding lama itu', () => {
      const older = makeSounding({ id: 'snd-old', date: '2026-10-10', time: '10:00', calculatedLiters: 2800 });
      const latest = makeSounding({
        id: 'snd-latest',
        date: '2026-10-15',
        time: '19:00',
        calculatedLiters: 2950,
        systemStockLiters: 3100, // stok sistem SEBELUM sounding ini diterapkan - inilah "asal"-nya
      });
      const tankSyncedToLatest: TankConfig = {
        ...tank,
        currentStockLiters: 2950,
        lastSoundingDate: '2026-10-15',
        lastSoundingLiters: 2950,
      };
      const { hook, setTank, logTankStockChange } = setup({ soundings: [latest, older], tank: tankSyncedToLatest });
      hook.handleDeleteSounding('snd-latest');

      expect(setTank).toHaveBeenCalled();
      const updater = setTank.mock.calls[0][0];
      const result = updater(tankSyncedToLatest);
      // Metadata "tera terakhir" (murni informatif) boleh jatuh ke sounding lama yang tersisa...
      expect(result.lastSoundingDate).toBe('2026-10-10');
      expect(result.lastSoundingLiters).toBe(2800);
      // ...tapi NILAI STOK HIDUP harus kembali ke asal (systemStockLiters milik snd-latest), BUKAN
      // ke 2800 (nilai usang milik snd-old yang akan menghapus transaksi sah di antara keduanya).
      expect(result.currentStockLiters).toBe(3100);

      expect(logTankStockChange).toHaveBeenCalledWith(
        expect.objectContaining({
          source: 'SOUNDING',
          sourceReferenceId: 'snd-latest',
          previousStockLiters: 2950,
          newStockLiters: 3100,
        })
      );
    });

    it('menghapus SATU-SATUNYA sounding (sumber tera terakhir) mengosongkan metadata tera tangki DAN mengembalikan stok ke systemStockLiters (asal sebelum sounding ini diterapkan) - persis laporan pengguna "stocknya tidak kembali ke asal"', () => {
      const only = makeSounding({
        id: 'snd-only',
        date: '2026-10-15',
        time: '19:00',
        calculatedLiters: 2950,
        systemStockLiters: 3200, // stok asal sebelum sounding ini masuk
      });
      const tankSyncedToOnly: TankConfig = {
        ...tank,
        currentStockLiters: 2950,
        lastSoundingDate: '2026-10-15',
        lastSoundingLiters: 2950,
      };
      const { hook, setTank, logTankStockChange } = setup({ soundings: [only], tank: tankSyncedToOnly });
      hook.handleDeleteSounding('snd-only');

      expect(setTank).toHaveBeenCalled();
      const updater = setTank.mock.calls[0][0];
      const result = updater(tankSyncedToOnly);
      expect(result.lastSoundingDate).toBe('');
      expect(result.lastSoundingLiters).toBeUndefined();
      expect(result.currentStockLiters).toBe(3200); // kembali ke asal, bukan tetap nyangkut di 2950

      expect(logTankStockChange).toHaveBeenCalledWith(
        expect.objectContaining({
          source: 'SOUNDING',
          sourceReferenceId: 'snd-only',
          previousStockLiters: 2950,
          newStockLiters: 3200,
        })
      );
    });

    it('menghapus sounding LAMA (bukan sumber tera terakhir tangki saat ini) TIDAK menyentuh tangki ATAU mencatat riwayat', () => {
      const older = makeSounding({ id: 'snd-old', date: '2026-10-10', time: '10:00', calculatedLiters: 2800 });
      const latest = makeSounding({ id: 'snd-latest', date: '2026-10-15', time: '19:00', calculatedLiters: 2950 });
      const tankSyncedToLatest: TankConfig = {
        ...tank,
        currentStockLiters: 2950,
        lastSoundingDate: '2026-10-15',
        lastSoundingLiters: 2950,
      };
      const { hook, setTank, logTankStockChange } = setup({ soundings: [latest, older], tank: tankSyncedToLatest });
      hook.handleDeleteSounding('snd-old');
      expect(setTank).not.toHaveBeenCalled();
      expect(logTankStockChange).not.toHaveBeenCalled();
    });

    // Audit pembatas input (diminta pengguna) - jalur resync-setelah-hapus punya sumber nilai
    // SENDIRI (systemStockLiters milik record yang dihapus), terpisah dari handleSaveSounding, jadi
    // perlu dibuktikan terpisah juga. Skenario: data LAMA yang sudah kepalang tersimpan sebelum
    // perbaikan klem ini ada (mis. systemStockLiters negatif dari bug lama) tidak boleh ikut
    // "menulari" stok tangki saat sounding itu dihapus.
    it('tetap mengklem stok ke [0, kapasitas] saat resync-setelah-hapus memakai systemStockLiters data LAMA yang di luar batas', () => {
      const only = makeSounding({
        id: 'snd-only',
        date: '2026-10-15',
        time: '19:00',
        calculatedLiters: 2950,
        systemStockLiters: -500, // data lama cacat (sebelum ada klem di SoundingLogModal.tsx)
      });
      const tankSyncedToOnly: TankConfig = {
        ...tank,
        currentStockLiters: 2950,
        lastSoundingDate: '2026-10-15',
        lastSoundingLiters: 2950,
      };
      const { hook, setTank } = setup({ soundings: [only], tank: tankSyncedToOnly });
      hook.handleDeleteSounding('snd-only');
      const updater = setTank.mock.calls[0][0];
      const result = updater(tankSyncedToOnly);
      expect(result.currentStockLiters).toBe(0);
    });
  });

  describe('handleDeleteMonthSoundings', () => {
    it('menampilkan dialog "tidak ada data" bila bulan target kosong', () => {
      const { hook, setConfirmConfig } = setup({ soundings: [makeSounding({ date: '2026-09-01' })] });
      hook.handleDeleteMonthSoundings('2026-10');
      const config = setConfirmConfig.mock.calls[0][0];
      expect(config.title).toContain('Tidak Ada Data');
      expect(config.isDestructive).toBe(false);
    });

    it('konfirmasi hapus bulan menghapus sounding, beban terkait, DAN melepas tautan di sales - tiga efek sekaligus', () => {
      const sndA = makeSounding({ id: 'sndA', date: '2026-10-05' });
      const sndB = makeSounding({ id: 'sndB', date: '2026-10-20' });
      const sndOther = makeSounding({ id: 'sndOther', date: '2026-09-15' });
      const linkedSale: SaleRecord = { id: 's1', soundingRecordId: 'sndA' } as any;
      const unrelatedSale: SaleRecord = { id: 's2', soundingRecordId: 'sndOther' } as any;

      const { hook, setConfirmConfig, setSoundings, setExpenses, setSales } = setup({
        soundings: [sndA, sndB, sndOther],
      });
      hook.handleDeleteMonthSoundings('2026-10');
      const config = setConfirmConfig.mock.calls[0][0];
      expect(config.isDestructive).toBe(true);
      expect(config.confirmLabel).toContain('2'); // 2 sounding bulan itu

      // Jalankan konfirmasi
      config.onConfirm();

      const soundingsUpdater = setSoundings.mock.calls[0][0];
      const soundingsResult: SoundingRecord[] = soundingsUpdater([sndA, sndB, sndOther]);
      expect(soundingsResult.map((s) => s.id)).toEqual(['sndOther']);

      const expensesUpdater = setExpenses.mock.calls[0][0];
      const expensesResult = expensesUpdater([
        { id: 'e1', sourceReferenceId: 'sndA' } as any,
        { id: 'e2', sourceReferenceId: 'sndOther' } as any,
      ]);
      expect(expensesResult.map((e: any) => e.id)).toEqual(['e2']);

      const salesUpdater = setSales.mock.calls[0][0];
      const salesResult = salesUpdater([linkedSale, unrelatedSale]);
      expect(salesResult[0].soundingRecordId).toBeUndefined(); // terlepas
      expect(salesResult[1].soundingRecordId).toBe('sndOther'); // tidak terpengaruh
    });
  });
});
