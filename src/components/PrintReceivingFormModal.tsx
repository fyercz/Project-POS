import React from 'react';
import { useModalA11y } from '../hooks/useModalA11y';
import { X, Printer, Fuel } from 'lucide-react';
import { PurchaseOrder, PertashopProfile } from '../types';
import { formatRupiah, formatNumber, formatLiter, formatDateIndo } from '../utils/formatters';

interface PrintReceivingFormModalProps {
  order: PurchaseOrder | null;
  onClose: () => void;
  profile: PertashopProfile;
}

/**
 * Form cetak resmi "Berita Acara Serah Terima BBM" untuk SATU DO yang SUDAH dibongkar (status
 * SELESAI) - diminta pengguna: "buatkan form cetak penerimaan DO". Mengikuti pola PERSIS seperti
 * PrintDailyReportModal.tsx (KOP surat, bar kontrol disembunyikan saat print via `print:hidden`,
 * window.print() native) - BUKAN lewat id CSS lama `#print-report-modal-container` (itu konvensi
 * modal cetak yang lebih lama; modal-modal cetak yang lebih baru seperti PrintSummaryReportModal
 * sudah pindah ke utility class `print:` Tailwind langsung di elemen, jadi modal ini ikut yang baru
 * supaya berdiri sendiri tanpa bergantung index.css).
 */
export const PrintReceivingFormModal: React.FC<PrintReceivingFormModalProps> = ({
  order,
  onClose,
  profile,
}) => {
  // Lihat catatan Rules-of-Hooks di SalesEntryModal.tsx - hook ini wajib sebelum early return.
  const { containerRef, titleId } = useModalA11y(!!order, onClose);
  if (!order) return null;

  const actualLiters = order.actualLitersReceived ?? order.volumeLiters;
  const effectiveAdded = order.effectiveStockAdded ?? actualLiters;
  const varianceLiters = order.varianceLiters ?? (actualLiters - order.volumeLiters);
  const isOverflowClipped = effectiveAdded < actualLiters;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white">
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-4 print:max-h-none print:shadow-none print:rounded-none print:w-full print:my-0"
      >
        {/* Bar Kontrol Modal (disembunyikan saat print) */}
        <div className="bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3">
            <Printer className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 id={titleId} className="text-sm font-bold">Cetak Form Penerimaan DO</h2>
              <p className="text-xs text-slate-500">Berita Acara Serah Terima BBM - {order.poNumber}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
        <div className="p-6 sm:p-10 bg-white text-slate-900 font-sans text-xs space-y-6 max-h-[85vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0 print:m-0">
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
                BERITA ACARA SERAH TERIMA BBM
              </div>
              <div className="text-xs font-bold text-blue-800 mt-0.5">
                (Penerimaan Delivery Order)
              </div>
            </div>
          </div>

          {/* Nomor Dokumen */}
          <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 block">No. Purchase Order (Internal):</span>
              <strong className="font-mono text-slate-900">{order.poNumber}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">No. SO Pertamina:</span>
              <strong className="font-mono text-slate-900">{order.soPertaminaNumber || '-'}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">No. Delivery Order (DO):</span>
              <strong className="font-mono text-slate-900">{order.doPertaminaNumber || '-'}</strong>
            </div>
          </div>

          {/* Section I: Info Pengiriman */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 border-b border-slate-200 pb-1">
              I. Informasi Pengiriman
            </h3>
            <table className="w-full border-collapse border border-slate-300 text-left">
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="p-2 bg-slate-50 font-medium text-slate-600 w-1/3">Tanggal Pemesanan</td>
                  <td className="p-2 border-l border-slate-200">{formatDateIndo(order.orderDate)}</td>
                  <td className="p-2 bg-slate-50 font-medium text-slate-600 border-l border-slate-300 w-1/4">Estimasi Tiba</td>
                  <td className="p-2 border-l border-slate-200">{formatDateIndo(order.estimatedDeliveryDate)}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-2 bg-slate-50 font-medium text-slate-600">Tanggal Bongkar Aktual</td>
                  <td className="p-2 border-l border-slate-200 font-bold text-blue-900">
                    {order.actualDeliveryDate ? formatDateIndo(order.actualDeliveryDate) : '-'}
                  </td>
                  <td className="p-2 bg-slate-50 font-medium text-slate-600 border-l border-slate-300">Depot Pengirim</td>
                  <td className="p-2 border-l border-slate-200">{order.supplyDepot || '-'}</td>
                </tr>
                <tr>
                  <td className="p-2 bg-slate-50 font-medium text-slate-600">Mobil Tangki (Plat Nomor)</td>
                  <td className="p-2 border-l border-slate-200 font-mono font-bold">{order.truckPlateNumber || '-'}</td>
                  <td className="p-2 bg-slate-50 font-medium text-slate-600 border-l border-slate-300">Nama Supir</td>
                  <td className="p-2 border-l border-slate-200">{order.driverName || '-'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Section II: Rincian Volume & Sounding */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 border-b border-slate-200 pb-1 flex items-center gap-1.5">
              <Fuel className="w-3.5 h-3.5 text-blue-700" />
              <span>II. Rincian Volume BBM & Verifikasi Sounding Tangki</span>
            </h3>
            <table className="w-full border-collapse border border-slate-300 text-left">
              <thead>
                <tr className="bg-slate-100 font-bold border-b border-slate-300">
                  <th className="p-2 border-r border-slate-300">Produk</th>
                  <th className="p-2 text-right border-r border-slate-300">Volume Dipesan (DO)</th>
                  <th className="p-2 text-right border-r border-slate-300">Sounding Sebelum</th>
                  <th className="p-2 text-right border-r border-slate-300">Sounding Sesudah</th>
                  <th className="p-2 text-right border-r border-slate-300">Diterima Fisik</th>
                  <th className="p-2 text-right">Selisih (Losses/Gain)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="p-2 border-r border-slate-200 font-medium">{order.productName}</td>
                  <td className="p-2 text-right border-r border-slate-200 font-mono font-bold">
                    {order.volumeKL} KL ({formatNumber(order.volumeLiters)} L)
                  </td>
                  <td className="p-2 text-right border-r border-slate-200 font-mono">
                    {order.soundingBeforeCm !== undefined ? `${order.soundingBeforeCm} cm` : '-'}
                    <div className="text-[10px] text-slate-500">
                      ({formatNumber(order.soundingBeforeLiters || 0)} L)
                    </div>
                  </td>
                  <td className="p-2 text-right border-r border-slate-200 font-mono">
                    {order.soundingAfterCm !== undefined ? `${order.soundingAfterCm} cm` : '-'}
                    <div className="text-[10px] text-slate-500">
                      ({formatNumber(order.soundingAfterLiters || 0)} L)
                    </div>
                  </td>
                  <td className="p-2 text-right border-r border-slate-200 font-mono font-black text-emerald-800">
                    {formatNumber(actualLiters)} L
                  </td>
                  <td
                    className={`p-2 text-right font-mono font-bold ${
                      varianceLiters === 0
                        ? 'text-slate-500'
                        : varianceLiters > 0
                        ? 'text-blue-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {varianceLiters === 0 ? 'Sesuai (0 L)' : `${varianceLiters > 0 ? '+' : ''}${formatNumber(varianceLiters)} L`}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-3 gap-3 mt-2 text-[11px]">
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <span className="text-slate-500 block">Densitas BBM:</span>
                <strong className="font-mono text-slate-900">{order.density ? `${order.density} g/ml` : '-'}</strong>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <span className="text-slate-500 block">Suhu BBM:</span>
                <strong className="font-mono text-slate-900">{order.temperature ? `${order.temperature} °C` : '-'}</strong>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <span className="text-slate-500 block">Efektif Masuk Tangki:</span>
                <strong className="font-mono text-blue-800">{formatLiter(effectiveAdded)}</strong>
              </div>
            </div>

            {isOverflowClipped && (
              <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px]">
                <strong>Catatan:</strong> Volume efektif yang masuk tangki dibatasi oleh kapasitas tangki pendam
                (selisih {formatLiter(actualLiters - effectiveAdded)} tidak tertampung).
              </div>
            )}
          </div>

          {/* Section III: Rincian Harga & Tagihan */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 border-b border-slate-200 pb-1">
              III. Rincian Harga & Tagihan
            </h3>
            <table className="w-full border-collapse border border-slate-300">
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="p-2 bg-slate-50 font-medium text-slate-600">Harga Beli per Liter</td>
                  <td className="p-2 text-right font-mono font-bold text-slate-900">
                    {formatRupiah(order.buyPricePerLiter)}
                  </td>
                </tr>
                {(order.pbbkbPercent !== undefined || order.ppnPercent !== undefined) && (
                  <tr className="border-b border-slate-200">
                    <td className="p-2 bg-slate-50 font-medium text-slate-600">PBBKB / PPN (Informasi)</td>
                    <td className="p-2 text-right font-mono text-slate-700">
                      {order.pbbkbPercent !== undefined ? `PBBKB ${order.pbbkbPercent}%` : ''}
                      {order.pbbkbPercent !== undefined && order.ppnPercent !== undefined ? ' • ' : ''}
                      {order.ppnPercent !== undefined ? `PPN ${order.ppnPercent}%` : ''}
                    </td>
                  </tr>
                )}
                <tr className="border-b border-slate-200">
                  <td className="p-2 bg-slate-50 font-medium text-slate-600">Volume Ditagihkan (sesuai DO)</td>
                  <td className="p-2 text-right font-mono font-bold text-slate-900">
                    {formatNumber(order.volumeLiters)} L
                  </td>
                </tr>
                <tr className="bg-slate-100 font-black">
                  <td className="p-2">TOTAL TAGIHAN</td>
                  <td className="p-2 text-right font-mono text-base text-emerald-800">
                    {formatRupiah(order.totalAmount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {order.notes && (
            <div className="p-2.5 bg-blue-50/50 rounded-lg text-slate-700 text-[11px] border border-blue-100">
              <strong>Catatan Tambahan:</strong> {order.notes}
            </div>
          )}

          {/* Section IV: Tanda Tangan */}
          <div className="pt-6 border-t border-slate-300">
            <div className="text-xs text-slate-500 mb-4 text-center italic">
              Dokumen ini menyatakan bahwa serah terima BBM di atas telah dilaksanakan sesuai dengan hasil pengukuran
              sounding tangki secara fisik dan disetujui oleh kedua belah pihak.
            </div>

            <div className="grid grid-cols-3 gap-6 text-center text-xs">
              <div>
                <div className="text-slate-600 font-medium">Supir / Pengirim TBBM</div>
                <div className="h-16 border-b border-slate-400 mx-4" />
                <div className="mt-1 font-bold text-slate-800">( {order.driverName || '......................'} )</div>
              </div>

              <div>
                <div className="text-slate-600 font-medium">Operator Penerima Pertashop</div>
                <div className="h-16 border-b border-slate-400 mx-4" />
                <div className="mt-1 font-bold text-slate-800">( ...................... )</div>
              </div>

              <div>
                <div className="text-slate-600 font-medium">Pengelola / Owner Pertashop</div>
                <div className="h-16 border-b border-slate-400 mx-4" />
                <div className="mt-1 font-bold text-slate-800">( {profile.ownerName} )</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
