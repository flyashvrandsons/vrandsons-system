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
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="block text-xs font-semibold text-slate-600">{label}</label>
        <button
          type="button"
          onClick={() => setQuickOpen((v) => !v)}
          className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
        >
          {quickOpen ? 'Cancel' : '+ Add Mode'}
        </button>
      </div>

      {quickOpen && (
        <div className="flex gap-1.5 mb-2 p-1.5 bg-blue-50/70 border border-blue-200 rounded-xl">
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
            placeholder="e.g. RTGS / PayTM / Draft"
            className="flex-1 px-2.5 py-1 text-xs bg-white border border-blue-300 rounded-lg focus:outline-none"
            autoFocus
          />
          <button
            type="button"
            onClick={handleAdd}
            className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shrink-0"
          >
            Add
          </button>
        </div>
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
