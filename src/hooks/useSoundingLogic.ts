import type { Dispatch, SetStateAction, ReactNode } from 'react';
import { SoundingRecord, TankConfig, ExpenseRecord, SaleRecord, Product, PriceHistory } from '../types';
import { formatMonthYearId } from '../utils/pricing';
import { syncFuelVarianceToExpenses } from '../utils/fuelVarianceSync';
import type { LogTankStockChange } from '../utils/tankStockHistoryLogger';

/**
 * Diekstrak dari App.tsx sebagai bagian dari rekomendasi #7 di docs/REKOMENDASI_ARSITEKTUR.md -
 * domain KETIGA yang dipindah. INI DOMAIN PALING TERJALIN dari tiga yang sudah diekstrak
 * sejauh ini - butuh setTank (stok tangki), setExpenses (lewat utilitas bersama
 * syncFuelVarianceToExpenses - lihat src/utils/fuelVarianceSync.ts, yang DIEKSTRAK LEBIH
 * DULU sebagai langkah terpisah karena dipakai 3 domain berbeda, bukan cuma Sounding), setSales
 * (melepas tautan soundingRecordId saat sounding sebulan dihapus massal), DAN setConfirmConfig
 * (dialog konfirmasi UI - handleDeleteMonthSoundings menampilkan konfirmasi sebelum eksekusi).
 *
 * Tipe ConfirmConfig didefinisikan ulang di sini (bukan diimpor) karena di App.tsx masih berupa
 * tipe anonim inline - lihat juga ConfirmModal.tsx untuk komponen yang memakainya.
 */

export interface ConfirmConfigState {
  isOpen: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
}

export interface UseSoundingLogicParams {
  soundings: SoundingRecord[];
  setSoundings: Dispatch<SetStateAction<SoundingRecord[]>>;
  tank: TankConfig;
  setTank: Dispatch<SetStateAction<TankConfig>>;
  sales: SaleRecord[];
  setSales: Dispatch<SetStateAction<SaleRecord[]>>;
  setExpenses: Dispatch<SetStateAction<ExpenseRecord[]>>;
  products: Product[];
  priceHistory: PriceHistory[];
  editingSounding: SoundingRecord | null;
  setEditingSounding: Dispatch<SetStateAction<SoundingRecord | null>>;
  setIsSoundingModalOpen: Dispatch<SetStateAction<boolean>>;
  setConfirmConfig: Dispatch<SetStateAction<ConfirmConfigState>>;
  logTankStockChange: LogTankStockChange;
}

export function useSoundingLogic({
  soundings,
  setSoundings,
  tank,
  setTank,
  sales,
  setSales,
  setExpenses,
  products,
  priceHistory,
  editingSounding,
  setEditingSounding,
  setIsSoundingModalOpen,
  setConfirmConfig,
  logTankStockChange,
}: UseSoundingLogicParams) {
  const fuelVarianceDeps = { products, priceHistory, sales, setExpenses };

  // Klem pertahanan TERAKHIR (audit pembatas input, diminta pengguna) - dipasang di SEMUA titik
  // setTank di hook ini, terlepas dari klem yang sudah dipasang di sumbernya (SoundingLogModal.tsx/
  // SalesEntryModal.tsx). Dua alasan: (1) data lama yang SUDAH tersimpan sebelum perbaikan ini ada
  // kemungkinan masih mengandung nilai di luar batas (mis. record sounding minus dari sebelum
  // perbaikan), dan nilai itu dipakai lagi lewat `removedRecord.systemStockLiters`/
  // `newLatest.calculatedLiters` saat resync; (2) prinsip defense-in-depth - jangan andalkan HANYA
  // klem di satu lapisan UI.
  const clampToTankRange = (liters: number) => Math.min(tank.totalCapacityLiters, Math.max(0, liters));

  const soundKey = (r: Pick<SoundingRecord, 'date' | 'time'>) => `${r.date}T${r.time || '00:00'}`;

  // Cari sounding paling baru (berdasarkan tanggal & jam) dari sebuah daftar. Dipakai untuk
  // menyinkronkan ulang metadata tera tangki (lastSoundingDate/lastSoundingLiters) setiap kali
  // sounding yang SEBELUMNYA jadi acuan tangki dihapus atau diedit sehingga tak lagi terbaru.
  const findLatestSounding = (list: SoundingRecord[]): SoundingRecord | null =>
    list.reduce<SoundingRecord | null>((acc, s) => (!acc || soundKey(s) > soundKey(acc) ? s : acc), null);

  // Apakah sebuah record sounding adalah sumber data lastSoundingDate/lastSoundingLiters tangki
  // SAAT INI? Dicocokkan lewat tanggal+volume karena TankConfig tidak menyimpan id sounding asal
  // (lastSoundingDate/Liters juga diisi dari alur penjualan & penerimaan DO, bukan eksklusif modul
  // sounding ini).
  const isTankSyncedFrom = (record: SoundingRecord) =>
    record.date === tank.lastSoundingDate && record.calculatedLiters === tank.lastSoundingLiters;

  // Setelah sounding sumber acuan tangki hilang (dihapus, atau diedit jadi tak lagi terbaru),
  // sinkronkan ulang tangki ke sounding terbaru yang MASIH TERSISA.
  //
  // PENTING soal NILAI STOK yang dipakai (bug dilaporkan pengguna: "ketika dihapus hasil
  // sticknya, stocknya tidak kembali ke asal"):
  //  - Bila sounding (atau record lain) yang TERSISA benar-benar lebih baru dari posisi
  //    kronologis sounding yang hilang, nilai calculatedLiters-nya SAH dipakai apa adanya -
  //    sounding itu sendiri sudah memperhitungkan semua transaksi s.d. tanggalnya sendiri.
  //  - TAPI bila tidak ada yang lebih baru (kasus paling umum: menghapus sounding yang memang
  //    PALING BARU, atau satu-satunya) - sounding/record yang tersisa, kalau ada, PASTI lebih
  //    LAMA dan karenanya SUDAH USANG: nilainya tidak memperhitungkan penjualan/DO yang terjadi
  //    SESUDAHNYA tapi SEBELUM sounding yang hilang itu disimpan. Memakai nilai itu akan
  //    menghapus jejak transaksi sah yang terjadi di antaranya.
  //    Acuan yang BENAR untuk kasus ini adalah systemStockLiters milik record yang
  //    hilang/diedit itu SENDIRI - snapshot stok sistem persis SEBELUM sounding itu diterapkan
  //    (diisi dari tank.currentStockLiters saat disimpan, lihat SoundingLogModal.tsx). Inilah
  //    "asal" yang dimaksud pengguna.
  const resyncTankAfterLatestSoundingChanged = (remainingSoundings: SoundingRecord[], removedRecord: SoundingRecord) => {
    const newLatest = findLatestSounding(remainingSoundings);
    const newLatestIsGenuinelyNewer = !!newLatest && soundKey(newLatest) > soundKey(removedRecord);
    const previousStockLiters = tank.currentStockLiters;
    const nextStockLiters = clampToTankRange(
      previousStockLiters === removedRecord.calculatedLiters
        ? newLatestIsGenuinelyNewer
          ? newLatest!.calculatedLiters
          : removedRecord.systemStockLiters
        : previousStockLiters
    );
    setTank((prev) => ({
      ...prev,
      lastSoundingDate: newLatest ? newLatest.date : '',
      lastSoundingLiters: newLatest ? newLatest.calculatedLiters : undefined,
      currentStockLiters: nextStockLiters,
    }));
    logTankStockChange({
      source: 'SOUNDING',
      sourceReferenceId: removedRecord.id,
      previousStockLiters,
      newStockLiters: nextStockLiters,
      description: newLatestIsGenuinelyNewer
        ? `Sinkron ulang ke sounding lain (Op. ${newLatest!.operatorName}, ${newLatest!.date}) setelah sounding tera (${removedRecord.date}, Op. ${removedRecord.operatorName}) dihapus/diedit`
        : `Stok dikembalikan ke asal (sebelum sounding tera ${removedRecord.date}, Op. ${removedRecord.operatorName}, diterapkan) setelah sounding tsb dihapus/diedit`,
    });
  };

  const handleEditSounding = (sounding: SoundingRecord) => {
    setEditingSounding(sounding);
    setIsSoundingModalOpen(true);
  };

  const handleSaveSounding = (recordData: Omit<SoundingRecord, 'id'>, newStockLiters: number, editingId?: string) => {
    const idToUpdate = editingId || editingSounding?.id;
    const finalRecordId = idToUpdate || `snd-${Date.now()}`;
    // Klem pertahanan terakhir - lihat catatan clampToTankRange di atas. `newStockLiters` datang
    // dari form (SoundingLogModal.tsx), yang sudah diklem di sisi UI, tapi jangan andalkan itu saja.
    const safeNewStockLiters = clampToTankRange(newStockLiters);

    // Hanya terapkan ke stok tangki SAAT INI bila record ini adalah sounding PALING BARU
    // (berdasarkan tanggal & jam). Mengedit sounding lama (mis. koreksi typo bulan lalu) tidak
    // boleh menimpa stok hari ini yang sudah berubah akibat penjualan/DO sesudahnya.
    const othersForComparison = soundings.filter((s) => s.id !== idToUpdate);
    const isLatest = !othersForComparison.some((s) => soundKey(s) > soundKey(recordData));

    if (idToUpdate) {
      // Pertahankan status "dikecualikan dari beban otomatis" bila sebelumnya sudah ditetapkan,
      // supaya mengedit angka sounding tidak diam-diam memunculkan lagi beban yang sengaja dihapus.
      const prevRecord = soundings.find((s) => s.id === idToUpdate);
      const prevExcluded = prevRecord?.varianceExpenseExcluded;
      const updated = soundings.map((s) =>
        s.id === idToUpdate ? { ...recordData, id: idToUpdate, varianceExpenseExcluded: prevExcluded } : s
      );
      setSoundings(updated);
      if (isLatest) {
        const previousStockLiters = tank.currentStockLiters;
        setTank((prev) => ({
          ...prev,
          currentStockLiters: safeNewStockLiters,
          lastSoundingDate: recordData.date,
          lastSoundingLiters: recordData.calculatedLiters,
        }));
        logTankStockChange({
          source: 'SOUNDING',
          sourceReferenceId: idToUpdate,
          previousStockLiters,
          newStockLiters: safeNewStockLiters,
          description: `Sounding diedit (Op. ${recordData.operatorName}, ${recordData.date}) - tera fisik ${recordData.calculatedLiters} L`,
        });
      } else if (prevRecord && isTankSyncedFrom(prevRecord)) {
        // Record ini SEBELUMNYA jadi sumber acuan tangki (lastSoundingDate/Liters), tapi hasil
        // edit (mis. tanggal dikoreksi mundur) membuatnya tak lagi yang terbaru. Tanpa ini,
        // tangki akan tetap menunjuk ke versi LAMA record yang sudah tidak berlaku - persis bug
        // yang dilaporkan: "history stok total tidak berubah" saat sounding diedit.
        resyncTankAfterLatestSoundingChanged(updated, prevRecord);
      }
      setEditingSounding(null);
    } else {
      const newRecord: SoundingRecord = {
        ...recordData,
        id: finalRecordId,
      };
      setSoundings([newRecord, ...soundings]);

      if (isLatest) {
        const previousStockLiters = tank.currentStockLiters;
        setTank((prev) => ({
          ...prev,
          currentStockLiters: safeNewStockLiters,
          lastSoundingDate: recordData.date,
          lastSoundingLiters: recordData.calculatedLiters,
        }));
        logTankStockChange({
          source: 'SOUNDING',
          sourceReferenceId: finalRecordId,
          previousStockLiters,
          newStockLiters: safeNewStockLiters,
          description: `Sounding baru (Op. ${recordData.operatorName}, ${recordData.date}) - tera fisik ${recordData.calculatedLiters} L`,
        });
      }
    }

    // Otomatis catat selisih loss atau gain sounding ke dalam pembukuan keuangan
    syncFuelVarianceToExpenses(
      fuelVarianceDeps,
      finalRecordId,
      'SOUNDING_TANGKI',
      recordData.date,
      recordData.time,
      recordData.varianceLiters,
      `Tera Stick Ukur Tangki (Op. ${recordData.operatorName})`,
      `Tera fisik ${recordData.calculatedLiters} L vs stok sistem ${recordData.systemStockLiters} L. ${recordData.notes || ''}`.trim()
    );
  };

  const handleDeleteSounding = (soundingId: string) => {
    const target = soundings.find((s) => s.id === soundingId);
    const remaining = soundings.filter((s) => s.id !== soundingId);
    setSoundings(remaining);
    // Hapus juga catatan pembukuan otomatis yang terkait dengan sounding ini
    setExpenses((prev) => prev.filter((e) => e.sourceReferenceId !== soundingId));

    // Bug dilaporkan pengguna: "ketika data sounding stik dihapus ... maka history stok total
    // tidak berubah". Dulu handler ini TIDAK PERNAH memanggil setTank, sehingga menghapus
    // sounding yang jadi acuan tera terakhir tangki meninggalkan tangki menunjuk ke data yang
    // sudah tidak ada. Sinkronkan ulang ke sounding terbaru yang tersisa bila perlu.
    if (target && isTankSyncedFrom(target)) {
      resyncTankAfterLatestSoundingChanged(remaining, target);
    }
  };

  // Hapus semua sounding pada SATU bulan tertentu (format YYYY-MM). Dulu terkunci ke "Agustus"
  // dan memakai includes('-08-') sehingga Agustus di semua tahun ikut terhapus.
  const handleDeleteMonthSoundings = (targetMonth: string) => {
    if (!/^\d{4}-\d{2}$/.test(targetMonth)) return;
    const inMonth = (d?: string) => !!d && d.startsWith(`${targetMonth}-`);
    const monthSoundings = soundings.filter((s) => inMonth(s.date));
    const label = formatMonthYearId(targetMonth);
    if (monthSoundings.length === 0) {
      setConfirmConfig({
        isOpen: true,
        title: `Tidak Ada Data Sounding ${label}`,
        message: `Tidak ditemukan catatan hasil sounding pada ${label}.`,
        confirmLabel: 'Tutup',
        cancelLabel: 'Kembali',
        isDestructive: false,
        onConfirm: () => {},
      });
      return;
    }

    setConfirmConfig({
      isOpen: true,
      title: `Hapus Semua Sounding ${label}`,
      message: `Apakah Anda yakin ingin menghapus seluruh (${monthSoundings.length}) catatan hasil sounding pada ${label}? Data ini akan dihapus permanen beserta beban selisih BBM-nya.`,
      confirmLabel: `Hapus Semua (${monthSoundings.length}) Sounding`,
      cancelLabel: 'Batal',
      isDestructive: true,
      onConfirm: () => {
        const removedIds = new Set(monthSoundings.map((s) => s.id));
        setSoundings((prev) => prev.filter((s) => !removedIds.has(s.id)));
        setExpenses((prev) => prev.filter((e) => !(e.sourceReferenceId && removedIds.has(e.sourceReferenceId))));
        // Lepaskan tautan sounding dari penjualan terkait
        setSales((prev) =>
          prev.map((s) => (s.soundingRecordId && removedIds.has(s.soundingRecordId) ? { ...s, soundingRecordId: undefined } : s))
        );
        // Sinkronkan ulang tera terakhir tangki bila record yang jadi SUMBER acuannya ikut
        // terhapus bulan ini - dulu hanya lastSoundingDate yang disentuh (itu pun cuma diisi
        // ulang dari tanggal, bukan dicocokkan ke sounding yang benar), lastSoundingLiters &
        // currentStockLiters sama sekali tidak ikut disinkronkan (bug yang sama dgn
        // handleDeleteSounding).
        const removedSource = monthSoundings.find((s) => isTankSyncedFrom(s));
        if (removedSource) {
          const remaining = soundings.filter((s) => !removedIds.has(s.id));
          resyncTankAfterLatestSoundingChanged(remaining, removedSource);
        }
      },
    });
  };

  return {
    handleEditSounding,
    handleSaveSounding,
    handleDeleteSounding,
    handleDeleteMonthSoundings,
  };
}
