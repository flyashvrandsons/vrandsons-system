import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useERP } from '../../context/ERPContext';

export const ConfirmDialog: React.FC = () => {
  const { confirmOptions, closeConfirm } = useERP();

  if (!confirmOptions) return null;

  return (
    <div className="no-print fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                confirmOptions.danger ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{confirmOptions.title}</h3>
              <p className="text-sm text-slate-500 mt-1">{confirmOptions.message}</p>
            </div>
          </div>
          <button onClick={closeConfirm} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center justify-end gap-2.5 mt-6">
          <button
            onClick={closeConfirm}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              confirmOptions.onConfirm();
              closeConfirm();
            }}
            className={`px-4 py-2 text-sm font-semibold text-white rounded-xl transition-colors ${
              confirmOptions.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {confirmOptions.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
