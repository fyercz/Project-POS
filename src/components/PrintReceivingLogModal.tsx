import React, { useState } from 'react';
import { useModalA11y } from '../hooks/useModalA11y';
import { X, Printer, Truck } from 'lucide-react';
import { PurchaseOrder, PertashopProfile } from '../types';
import {
  formatRupiah,
  formatNumber,
  formatShortDate,
  formatMonthYear,
  getTodayDateString,
} from '../utils/formatters';

interface PrintReceivingLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: PertashopProfile;
  orders: PurchaseOrder[];
}

/**
 * Diminta pengguna setelah form cetak per-DO (PrintReceivingFormModal.tsx) dirasa kurang pas:
 * "pdf nya saja, sama seperti laporan harian" -> diklarifikasi lagi jadi "mirip form log
 * penjualan" -> "tabel rekap banyak DO sekaligus" (BUKAN satu sertifikat per-DO, tapi TABEL LOG
 * berisi banyak DO dalam satu periode, seperti tabel "Rincian Penjualan per Shift" di
 * PrintDailyReportModal.tsx). Mengikuti pola PrintSummaryReportModal.tsx (filter per bulan, KOP
 * surat, window.print()) tapi fokus KHUSUS ke log penerimaan DO (bukan laporan finansial penuh) -
 * dan kolomnya LEBIH LENGKAP dari tabel ringkas "IV. Realisasi Penerimaan DO" yang sudah ada di
 * PrintSummaryReportModal (yang cuma punya No PO/produk/depot/nilai/status) - di sini ditambah
 * sounding sebelum/sesudah & selisih losses/gain, karena itu inti dari "penerimaan" DO.
 */
export const PrintReceivingLogModal: React.FC<PrintReceivingLogModalProps> = ({
  isOpen,
  onClose,
  profile,
  orders,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(getTodayDateString().substring(0, 7));

  // Lihat catatan Rules-of-Hooks di SalesEntryModal.tsx - hook ini wajib sebelum early return.
  const { containerRef, titleId } = useModalA11y(isOpen, onClose);
  if (!isOpen) return null;

  const availableMonths = Array.from(
    new Set(
      orders
        .filter((o) => o.status === 'SELESAI')
        .map((o) => (o.actualDeliveryDate || o.orderDate).substring(0, 7))
    )
  )
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a));
  if (!availableMonths.includes(selectedMonth)) {
    availableMonths.unshift(selectedMonth);
    availableMonths.sort((a, b) => b.localeCompare(a));
  }

  // Hanya DO yang SUDAH dibongkar (status SELESAI) yang masuk log "penerimaan" - DO yang masih
  // DIPESAN/PENGIRIMAN belum ada peristiwa penerimaan untuk dicatat.
  const monthOrders = orders
    .filter((o) => o.status === 'SELESAI' && (o.actualDeliveryDate || o.orderDate).startsWith(selectedMonth))
    .sort((a, b) => (a.actualDeliveryDate || a.orderDate).localeCompare(b.actualDeliveryDate || b.orderDate));

  const totalVolumeDO = monthOrders.reduce((acc, o) => acc + o.volumeLiters, 0);
  const totalVolumeDiterima = monthOrders.reduce(
    (acc, o) => acc + (o.actualLitersReceived ?? o.volumeLiters),
    0
  );
  const totalSelisih = totalVolumeDiterima - totalVolumeDO;
  const totalTagihan = monthOrders.reduce((acc, o) => acc + o.totalAmount, 0);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white">
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-200 overflow-hidden my-4 print:max-h-none print:shadow-none print:rounded-none print:w-full print:my-0"
      >
        {/* Bar Kontrol Modal (disembunyikan saat print) */}
        <div className="bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3">
            <Truck className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 id={titleId} className="text-sm font-bold">Cetak Log Penerimaan DO</h2>
              <p className="text-xs text-slate-500">Rekap seluruh DO yang diterima dalam satu bulan</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-white text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthYear(m)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Simpan PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-1.5 text-slate-500 hover:text-white rounded-lg hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Lembar Cetak */}
        <div className="p-6 sm:p-8 bg-white text-slate-900 font-sans text-xs space-y-5 max-h-[85vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0 print:m-0">
          {/* KOP Surat */}
          <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between">
            <div>
              <div className="text-xl font-black tracking-tight text-blue-900 font-serif">
                PERTAMINA PATRA NIAGA
              </div>
              <div className="text-sm font-bold uppercase text-slate-800 mt-0.5">
                {profile.pertashopName}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                Kode Registrasi Pertashop: <strong className="font-mono">{profile.pertashopCode}</strong> • {profile.location}
              </div>
              <div className="text-xs text-slate-500">
                Supply Point: {profile.tbbmDepot} • Pengelola: {profile.ownerName}
              </div>
            </div>

            <div className="text-right">
              <div className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                Dokumen Resmi Operasional
              </div>
              <div className="text-base font-black text-slate-900 mt-1">
                LOG PENERIMAAN DO PERTAMINA
              </div>
              <div className="text-xs font-bold text-blue-800 mt-0.5">{formatMonthYear(selectedMonth)}</div>
            </div>
          </div>

          {/* KPI Ringkas */}
          <div className="grid grid-cols-4 gap-3">
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg">
              <div className="text-[10px] uppercase font-bold text-blue-700">Jumlah DO Diterima</div>
              <div className="text-base font-black text-blue-900">{monthOrders.length}</div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-[10px] uppercase font-bold text-slate-600">Total Volume Dipesan</div>
              <div className="text-base font-black text-slate-900">{formatNumber(totalVolumeDO)} L</div>
            </div>
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg">
              <div className="text-[10px] uppercase font-bold text-emerald-700">Total Diterima Fisik</div>
              <div className="text-base font-black text-emerald-900">{formatNumber(totalVolumeDiterima)} L</div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-[10px] uppercase font-bold text-slate-600">Total Tagihan</div>
              <div className="text-base font-black text-slate-900">{formatRupiah(totalTagihan)}</div>
            </div>
          </div>

          {/* Tabel Log */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 border-b border-slate-200 pb-1">
              Rincian Penerimaan DO - {formatMonthYear(selectedMonth)}
            </h3>
            {monthOrders.length === 0 ? (
              <p className="text-slate-500 italic py-4 text-center">
                Tidak ada DO yang diterima pada bulan {formatMonthYear(selectedMonth)}.
              </p>
            ) : (
              <table className="w-full border-collapse border border-slate-300 text-left">
                <thead>
                  <tr className="bg-slate-100 font-bold border-b border-slate-300">
                    <th className="p-1.5 border-r border-slate-300">No</th>
                    <th className="p-1.5 border-r border-slate-300">Tgl Bongkar / No PO &amp; DO</th>
                    <th className="p-1.5 border-r border-slate-300">Depot &amp; Mobil Tangki</th>
                    <th className="p-1.5 text-right border-r border-slate-300">Volume DO</th>
                    <th className="p-1.5 text-right border-r border-slate-300">Diterima Fisik</th>
                    <th className="p-1.5 text-right border-r border-slate-300">Selisih</th>
                    <th className="p-1.5 text-right">Nilai Tagihan</th>
                  </tr>
                </thead>
                <tbody>
                  {monthOrders.map((po, idx) => {
                    const diterima = po.actualLitersReceived ?? po.volumeLiters;
                    const selisih = po.varianceLiters ?? diterima - po.volumeLiters;
                    return (
                      <tr key={po.id} className="border-b border-slate-200">
                        <td className="p-1.5 border-r border-slate-200 text-slate-500">{idx + 1}</td>
                        <td className="p-1.5 border-r border-slate-200">
                          <div className="font-mono font-bold">{po.poNumber}</div>
                          <div className="text-[10px] text-slate-500">
                            {formatShortDate(po.actualDeliveryDate || po.orderDate)}
                            {po.doPertaminaNumber ? ` • DO ${po.doPertaminaNumber}` : ''}
                          </div>
                        </td>
                        <td className="p-1.5 border-r border-slate-200">
                          <div>{po.supplyDepot || '-'}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {po.truckPlateNumber || ''}
                          </div>
                        </td>
                        <td className="p-1.5 text-right border-r border-slate-200 font-mono">
                          {formatNumber(po.volumeLiters)} L
                        </td>
                        <td className="p-1.5 text-right border-r border-slate-200 font-mono font-bold text-emerald-800">
                          {formatNumber(diterima)} L
                        </td>
                        <td
                          className={`p-1.5 text-right border-r border-slate-200 font-mono font-bold ${
                            selisih === 0 ? 'text-slate-500' : selisih > 0 ? 'text-blue-700' : 'text-rose-700'
                          }`}
                        >
                          {selisih === 0 ? '0 L' : `${selisih > 0 ? '+' : ''}${formatNumber(selisih)} L`}
                        </td>
                        <td className="p-1.5 text-right font-mono font-bold">{formatRupiah(po.totalAmount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-black border-t-2 border-slate-400">
                    <td className="p-1.5" colSpan={3}>
                      TOTAL
                    </td>
                    <td className="p-1.5 text-right font-mono border-l border-slate-300">
                      {formatNumber(totalVolumeDO)} L
                    </td>
                    <td className="p-1.5 text-right font-mono border-l border-slate-300">
                      {formatNumber(totalVolumeDiterima)} L
                    </td>
                    <td
                      className={`p-1.5 text-right font-mono border-l border-slate-300 ${
                        totalSelisih === 0 ? 'text-slate-600' : totalSelisih > 0 ? 'text-blue-700' : 'text-rose-700'
                      }`}
                    >
                      {totalSelisih === 0 ? '0 L' : `${totalSelisih > 0 ? '+' : ''}${formatNumber(totalSelisih)} L`}
                    </td>
                    <td className="p-1.5 text-right font-mono border-l border-slate-300 text-emerald-800">
                      {formatRupiah(totalTagihan)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          <div className="pt-6 border-t border-slate-300 text-center text-[11px] text-slate-500 italic">
            Log ini direkap dari seluruh DO berstatus "Selesai Dibongkar" pada periode {formatMonthYear(selectedMonth)}.
          </div>

          <div className="grid grid-cols-2 gap-10 text-center text-xs pt-4">
            <div>
              <div className="text-slate-600 font-medium">Dibuat oleh (Operator)</div>
              <div className="h-16 border-b border-slate-400 mx-6" />
              <div className="mt-1 font-bold text-slate-800">( ...................... )</div>
            </div>
            <div>
              <div className="text-slate-600 font-medium">Mengetahui (Pengelola / Owner)</div>
              <div className="h-16 border-b border-slate-400 mx-6" />
              <div className="mt-1 font-bold text-slate-800">( {profile.ownerName} )</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
