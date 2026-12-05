import React, { useState } from 'react';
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
  const { state, addPaymentMode } = useERP();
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

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1 gap-1">
        <label className="block text-[11px] font-semibold text-slate-600 truncate">{label}</label>
        <button
          type="button"
          onClick={() => setQuickOpen((v) => !v)}
          className="text-[10px] font-bold text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
        >
          {quickOpen ? 'Close' : '+ Add Mode'}
        </button>
      </div>

      {quickOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
          <div className="absolute right-0 bottom-full mb-1.5 z-50 w-64 p-2 bg-white border border-blue-200 rounded-xl shadow-xl space-y-1.5">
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
          </div>
        </>
      )}

      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      >
        {modes.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    </div>
  );
};
