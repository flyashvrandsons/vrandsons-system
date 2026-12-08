import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';

interface PaymentModeSelectorProps {
  value: string;
  onChange: (mode: string) => void;
  label?: string;
  className?: string;
}

export const PaymentModeSelector: React.FC<PaymentModeSelectorProps> = ({
  value,
  onChange,
  label = 'Payment Mode',
  className = 'w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-medium',
}) => {
  const { state, addPaymentMode, deletePaymentMode } = useERP();
  const [quickOpen, setQuickOpen] = useState(false);
  const [newMode, setNewMode] = useState('');

  const modes = state.settings.paymentModes?.length
    ? state.settings.paymentModes
    : ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other'];

  const handleAdd = () => {
    const trimmed = newMode.trim();
    if (!trimmed) return;
    addPaymentMode(trimmed);
    onChange(trimmed);
    setNewMode('');
    setQuickOpen(false);
  };

  const handleDelete = (modeToRemove: string) => {
    if (modes.length <= 1) return;
    const remaining = modes.filter((m) => m !== modeToRemove);
    deletePaymentMode(modeToRemove);
    if (value === modeToRemove && remaining.length > 0) {
      onChange(remaining[0]);
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1 gap-1">
        <label className="block text-[11px] font-semibold text-slate-600 truncate">{label}</label>
        <button
          type="button"
          onClick={() => setQuickOpen((v) => !v)}
          className="text-[10px] font-bold text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
        >
          {quickOpen ? 'Close' : '+ Add / Delete'}
        </button>
      </div>

      {quickOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
          <div className="absolute right-0 bottom-full mb-1.5 z-50 w-72 p-2.5 bg-white border border-blue-200 rounded-xl shadow-xl space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Add New Payment Mode
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newMode}
                onChange={(e) => setNewMode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAdd();
                  }
                }}
                placeholder="e.g. RTGS / PayTM / Normal"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-blue-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                autoFocus
              />
              <button
                type="button"
                onClick={handleAdd}
                className="px-3 py-1.5 bg-[#00254f] hover:bg-[#001d3f] text-white rounded-lg text-xs font-bold shrink-0"
              >
                Add
              </button>
            </div>

            <div className="pt-1.5 border-t border-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Saved Payment Methods ({modes.length})
              </p>
              <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                {modes.map((m) => (
                  <div
                    key={m}
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs ${
                      m === value ? 'bg-blue-50 text-blue-800 font-semibold' : 'bg-slate-50 text-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onChange(m);
                        setQuickOpen(false);
                      }}
                      className="flex-1 text-left truncate"
                    >
                      {m}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m)}
                      disabled={modes.length <= 1}
                      title={modes.length <= 1 ? 'At least one mode required' : `Delete ${m}`}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      <div className="flex items-center gap-1.5">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`flex-1 min-w-0 ${className}`}
        >
          {modes.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
          {value && !modes.includes(value) && (
            <option value={value}>{value}</option>
          )}
        </select>
        <button
          type="button"
          onClick={() => handleDelete(value)}
          disabled={modes.length <= 1 || !modes.includes(value)}
          title={modes.length <= 1 ? 'At least one mode required' : `Delete "${value}"`}
          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
