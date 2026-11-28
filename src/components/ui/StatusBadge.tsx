import React from 'react';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

const COLOR_MAP: Record<string, string> = {
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Adequate: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Settled: 'bg-slate-100 text-slate-700 border-slate-200',
  Partial: 'bg-amber-50 text-amber-700 border-amber-200',
  'Low Stock': 'bg-amber-50 text-amber-700 border-amber-200',
  Maintenance: 'bg-amber-50 text-amber-700 border-amber-200',
  Unpaid: 'bg-slate-100 text-slate-700 border-slate-200',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
  'Out of Stock': 'bg-rose-50 text-rose-700 border-rose-200',
  Inactive: 'bg-slate-100 text-slate-500 border-slate-200',
  Customer: 'bg-blue-50 text-blue-700 border-blue-200',
  Supplier: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Both: 'bg-violet-50 text-violet-700 border-violet-200',
  Own: 'bg-blue-50 text-blue-700 border-blue-200',
  Hired: 'bg-amber-50 text-amber-700 border-amber-200',
  'Net Receivable': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Net Payable': 'bg-rose-50 text-rose-700 border-rose-200',
  'Credit Note': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Debit Note': 'bg-amber-50 text-amber-700 border-amber-200',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  const cls = COLOR_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center font-semibold border rounded-full whitespace-nowrap ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs'
      } ${cls}`}
    >
      {status}
    </span>
  );
};
