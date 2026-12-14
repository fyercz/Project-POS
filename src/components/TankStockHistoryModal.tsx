import React, { useMemo, useState } from 'react';
import { X, History, ArrowUpCircle, ArrowDownCircle, Filter } from 'lucide-react';
import { TankStockChangeSource, TankStockHistoryEntry } from '../types';
import { TANK_STOCK_CHANGE_SOURCE_LABELS } from '../utils/tankStockHistory';
import { formatNumber } from '../utils/formatters';
import { useModalA11y } from '../hooks/useModalA11y';

interface TankStockHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: TankStockHistoryEntry[];
  tankName: string;
}

const SOURCE_FILTER_OPTIONS: Array<{ value: TankStockChangeSource | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Semua Sumber' },
  ...(Object.keys(TANK_STOCK_CHANGE_SOURCE_LABELS) as TankStockChangeSource[]).map((source) => ({
    value: source,
    label: TANK_STOCK_CHANGE_SOURCE_LABELS[source],
  })),
];

export const TankStockHistoryModal: React.FC<TankStockHistoryModalProps> = ({
  isOpen,
  onClose,
  history,
  tankName,
}) => {
  const { containerRef, titleId } = useModalA11y(isOpen, onClose);
  const [sourceFilter, setSourceFilter] = useState<TankStockChangeSource | 'ALL'>('ALL');

  // Riwayat disimpan paling-baru-ditambah-duluan (prepend) di App.tsx saat dicatat, tapi urutkan
  // ulang eksplisit di sini berdasar timestamp string (format "YYYY-MM-DD HH:mm:ss", urut leksikal
  // = urut kronologis) - jangan andalkan urutan penyimpanan, karena entri hasil restore backup
  // bisa datang dalam urutan apa saja.
  const sortedHistory = useMemo(
    () => [...history].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [history]
  );

  const filteredHistory = useMemo(
    () => (sourceFilter === 'ALL' ? sortedHistory : sortedHistory.filter((e) => e.source === sourceFilter)),
    [sortedHistory, sourceFilter]
  );

  if (!isOpen) return null;

  return (
    <div
      id="tank-stock-history-modal-overlay"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        ref={containerRef}
        id="tank-stock-history-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-6 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 bg-violet-100 text-violet-600">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 id={titleId} className="text-base font-bold text-slate-800 leading-snug">
                Riwayat Perubahan Stok Tangki
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{tankName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-100 flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            id="tank-stock-history-source-filter"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as TankStockChangeSource | 'ALL')}
            className="text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-violet-400"
          >
            {SOURCE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-slate-400 ml-auto">{filteredHistory.length} entri</span>
        </div>

        <div className="overflow-y-auto flex-1 p-6 pt-4">
          {filteredHistory.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-sm">
              {history.length === 0
                ? 'Belum ada riwayat perubahan stok yang tercatat.'
                : 'Tidak ada entri untuk sumber yang dipilih.'}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filteredHistory.map((entry) => {
                const isIncrease = entry.deltaLiters > 0;
                const isNoChange = Math.abs(entry.deltaLiters) < 0.01;
                return (
                  <li
                    key={entry.id}
                    className="flex items-start gap-3 bg-slate-50 border border-slate-100 rounded-xl p-3.5"
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isNoChange
                          ? 'bg-slate-200 text-slate-500'
                          : isIncrease
                          ? 'bg-emerald-100 text-emerald-600'
                          : 'bg-rose-100 text-rose-600'
                      }`}
                    >
                      {isIncrease ? (
                        <ArrowUpCircle className="w-4 h-4" />
                      ) : (
                        <ArrowDownCircle className="w-4 h-4" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-violet-600 uppercase tracking-wide">
                          {TANK_STOCK_CHANGE_SOURCE_LABELS[entry.source]}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">{entry.timestamp}</span>
                      </div>
                      <p className="text-xs text-slate-700 mt-1 leading-relaxed">{entry.description}</p>
                      <div className="mt-1.5 text-xs font-mono flex items-center gap-2 flex-wrap">
                        <span className="text-slate-400">
                          {formatNumber(entry.previousStockLiters)} L &rarr; {formatNumber(entry.newStockLiters)} L
                        </span>
                        <span
                          className={`font-bold ${
                            isNoChange ? 'text-slate-400' : isIncrease ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          ({isIncrease ? '+' : ''}
                          {formatNumber(entry.deltaLiters)} L)
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
