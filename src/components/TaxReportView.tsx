import React, { useMemo, useState, useEffect } from 'react';
import { Landmark, Info, AlertTriangle, Printer } from 'lucide-react';
import { SaleRecord, ExpenseRecord, PertashopProfile } from '../types';
import { formatRupiah, sumExpensesNetOfFuelGain } from '../utils/formatters';
import { calculateCorporateTaxEstimate } from '../utils/corporateTaxCalc';

interface TaxReportViewProps {
  sales: SaleRecord[];
  expenses: ExpenseRecord[];
  profile: PertashopProfile;
  selectedYear: number;
  availableYears: number[];
  onSelectYear: (year: number) => void;
}

// Identitas badan usaha (nama CV & NPWP) belum dimodelkan di PertashopProfile (profil yang ada
// hanya untuk identitas Pertashop operasional), jadi disimpan terpisah di localStorage - ringan,
// tidak menyentuh StorageService/skema backup yang sudah ada.
const TAX_IDENTITY_STORAGE_KEY = 'pertashop_tax_identity_v1';

interface TaxIdentity {
  namaBadan: string;
  npwp: string;
}

function loadTaxIdentity(): TaxIdentity {
  try {
    const raw = localStorage.getItem(TAX_IDENTITY_STORAGE_KEY);
    if (raw) return { namaBadan: '', npwp: '', ...JSON.parse(raw) };
  } catch {
    // abaikan - localStorage mungkin tidak tersedia/korup, pakai default kosong
  }
  return { namaBadan: '', npwp: '' };
}

export const TaxReportView: React.FC<TaxReportViewProps> = ({
  sales,
  expenses,
  profile,
  selectedYear,
  availableYears,
  onSelectYear,
}) => {
  const [identity, setIdentity] = useState<TaxIdentity>(() => loadTaxIdentity());
  const [koreksiPositif, setKoreksiPositif] = useState<number>(0);
  const [koreksiNegatif, setKoreksiNegatif] = useState<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(TAX_IDENTITY_STORAGE_KEY, JSON.stringify(identity));
    } catch {
      // localStorage penuh/tidak tersedia - abaikan, ini hanya kenyamanan pengisian ulang form
    }
  }, [identity]);

  const yearSales = useMemo(
    () => sales.filter((s) => s.transactionDate.startsWith(String(selectedYear))),
    [sales, selectedYear]
  );
  const yearExpenses = useMemo(
    () => expenses.filter((e) => e.date.startsWith(String(selectedYear))),
    [expenses, selectedYear]
  );

  const omzetBruto = useMemo(() => yearSales.reduce((acc, s) => acc + s.totalRevenue, 0), [yearSales]);
  const labaKotor = useMemo(() => yearSales.reduce((acc, s) => acc + s.totalProfit, 0), [yearSales]);
  const bebanUsaha = useMemo(() => sumExpensesNetOfFuelGain(yearExpenses), [yearExpenses]);

  const taxEstimate = useMemo(
    () =>
      calculateCorporateTaxEstimate({
        omzetBruto,
        labaKotor,
        bebanUsaha,
        koreksiFiskalPositif: koreksiPositif || 0,
        koreksiFiskalNegatif: koreksiNegatif || 0,
      }),
    [omzetBruto, labaKotor, bebanUsaha, koreksiPositif, koreksiNegatif]
  );

  const hasData = yearSales.length > 0 || yearExpenses.length > 0;

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Disclaimer - selalu tampil paling atas, tidak boleh terlewat */}
      <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-3 text-xs text-amber-900 print:bg-white print:border-slate-400">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Estimasi internal, bukan formulir resmi SPT Tahunan 1771</p>
          <p>
            Angka di halaman ini dihitung otomatis dari data pembukuan yang ada di aplikasi (omzet, laba kotor, beban
            usaha) dan BELUM memperhitungkan koreksi fiskal riil seperti penyusutan fiskal aset, kompensasi kerugian
            tahun pajak sebelumnya, atau biaya yang tidak diperkenankan menurut UU PPh Pasal 9. Gunakan sebagai bahan
            referensi/pembukuan internal, dan verifikasikan ke konsultan pajak atau akuntan sebelum melaporkan SPT
            Tahunan resmi ke DJP. Tarif & ambang batas fasilitas dapat berubah sewaktu-waktu sesuai peraturan terbaru.
          </p>
        </div>
      </div>

      {/* Header & Pilih Tahun */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-50 rounded-xl">
            <Landmark className="w-5 h-5 text-blue-700" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Estimasi Laporan Pajak Badan (PPh Badan)</h3>
            <p className="text-[11px] text-slate-500">Tahun Pajak {selectedYear} &middot; {profile.pertashopName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center space-x-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
            <span className="text-xs font-medium text-slate-500">Tahun Pajak:</span>
            <select
              value={selectedYear}
              onChange={(e) => onSelectYear(Number(e.target.value))}
              className="bg-transparent text-xs font-bold text-slate-900 focus:outline-hidden cursor-pointer"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak</span>
          </button>
        </div>
      </div>

      {!hasData && (
        <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
          Belum ada data penjualan/pengeluaran untuk tahun {selectedYear}.
        </div>
      )}

      {/* Identitas Badan Usaha */}
      <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/80 print:border-slate-400">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-3">Identitas Wajib Pajak Badan</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Badan Usaha (CV)</label>
            <input
              type="text"
              value={identity.namaBadan}
              onChange={(e) => setIdentity((prev) => ({ ...prev, namaBadan: e.target.value }))}
              placeholder="mis. CV Berkah Abadi Multi Solusi"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 print:border-slate-400 print:bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">NPWP Badan</label>
            <input
              type="text"
              value={identity.npwp}
              onChange={(e) => setIdentity((prev) => ({ ...prev, npwp: e.target.value }))}
              placeholder="XX.XXX.XXX.X-XXX.XXX"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-900 print:border-slate-400 print:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Ringkasan Peredaran Usaha & Laba */}
      <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/80 print:border-slate-400">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-3">
          Ringkasan Peredaran Usaha &amp; Laba Tahun {selectedYear}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[11px] text-slate-500 font-medium block">Peredaran Usaha (Omzet Bruto)</span>
            <span className="text-base font-mono font-bold text-slate-900">{formatRupiah(omzetBruto)}</span>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[11px] text-slate-500 font-medium block">Laba Kotor</span>
            <span className="text-base font-mono font-bold text-slate-900">{formatRupiah(labaKotor)}</span>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[11px] text-slate-500 font-medium block">Total Beban Usaha</span>
            <span className="text-base font-mono font-bold text-slate-900">{formatRupiah(bebanUsaha)}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Koreksi Fiskal Positif (opsional)
            </label>
            <input
              type="number"
              min={0}
              value={koreksiPositif || ''}
              onChange={(e) => setKoreksiPositif(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900"
            />
            <span className="text-[10px] text-slate-500 mt-1 block">
              Mis. biaya yang tidak boleh dikurangkan menurut fiskal (menambah laba kena pajak).
            </span>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Koreksi Fiskal Negatif (opsional)
            </label>
            <input
              type="number"
              min={0}
              value={koreksiNegatif || ''}
              onChange={(e) => setKoreksiNegatif(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900"
            />
            <span className="text-[10px] text-slate-500 mt-1 block">
              Mis. penghasilan yang bukan objek pajak (mengurangi laba kena pajak).
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="p-3.5 bg-blue-50/60 border border-blue-100 rounded-xl">
            <span className="text-[11px] text-blue-900 font-medium block">Laba Bersih Komersial</span>
            <span className="text-base font-mono font-bold text-blue-900">
              {formatRupiah(taxEstimate.labaBersihKomersial)}
            </span>
          </div>
          <div className="p-3.5 bg-blue-50/60 border border-blue-100 rounded-xl">
            <span className="text-[11px] text-blue-900 font-medium block">Laba Neto Fiskal</span>
            <span className="text-base font-mono font-bold text-blue-900">{formatRupiah(taxEstimate.labaNetoFiskal)}</span>
          </div>
        </div>

        <div className="mt-3.5 p-3.5 bg-slate-900 rounded-xl flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">Penghasilan Kena Pajak (PKP)</span>
          <span className="text-lg font-mono font-black text-white">{formatRupiah(taxEstimate.pkp)}</span>
        </div>
      </div>

      {/* Dua Skema PPh Badan Berdampingan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/80 print:border-slate-400">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              Skema 1: PPh Final UMKM (PP 23/2018)
            </h4>
            {taxEstimate.eligibleFinalUmkm ? (
              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px] font-bold">
                Memenuhi Syarat Omzet
              </span>
            ) : omzetBruto <= 0 ? (
              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-bold">
                Belum Ada Omzet
              </span>
            ) : (
              <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded text-[10px] font-bold">
                Omzet Melebihi Batas
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 mb-3">
            Tarif final atas peredaran bruto (omzet), tanpa memandang untung/rugi. Dibayar bulanan, tidak ada
            kompensasi kerugian.
          </p>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Dasar Pengenaan (Omzet)</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatRupiah(taxEstimate.pphFinalUmkm.dasarPengenaan)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Tarif</span>
              <span className="font-mono font-semibold text-slate-900">{taxEstimate.pphFinalUmkm.tarifPercent}%</span>
            </div>
          </div>
          <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-900">PPh Terutang / Tahun</span>
            <span className="font-mono font-black text-emerald-900">{formatRupiah(taxEstimate.pphFinalUmkm.pphTerutang)}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/80 print:border-slate-400">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-3">
            Skema 2: PPh Badan Normal + Fasilitas Pasal 31E
          </h4>
          <p className="text-[11px] text-slate-500 mb-3">
            Tarif normal atas PKP, dengan potongan 50% tarif untuk bagian PKP yang sebanding dengan omzet s.d. Rp4,8
            miliar (berlaku s.d. omzet Rp50 miliar/tahun).
          </p>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">PKP Mendapat Fasilitas</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatRupiah(taxEstimate.pphNormalDenganFasilitas.pkpFasilitas)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">PKP Tanpa Fasilitas</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatRupiah(taxEstimate.pphNormalDenganFasilitas.pkpNonFasilitas)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">PPh Tarif Normal Penuh (tanpa fasilitas)</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatRupiah(taxEstimate.pphNormalTanpaFasilitas.pphTerutang)}
              </span>
            </div>
          </div>
          <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between">
            <span className="text-xs font-bold text-blue-900">PPh Terutang dengan Fasilitas / Tahun</span>
            <span className="font-mono font-black text-blue-900">
              {formatRupiah(taxEstimate.pphNormalDenganFasilitas.pphTerutang)}
            </span>
          </div>
        </div>
      </div>

      {taxEstimate.catatan.length > 0 && (
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
          {taxEstimate.catatan.map((c, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-slate-600">
              <Info className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
              <span>{c}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
