import React from 'react';

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon?: React.ReactNode;
  accent?: 'blue' | 'emerald' | 'rose' | 'amber' | 'slate' | 'dark';
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  accent = 'blue',
  onClick,
}) => {
  if (accent === 'dark') {
    return (
      <div
        onClick={onClick}
        className={`rounded-2xl bg-[#00254f] text-white p-5 border border-[#001d3f] shadow-sm transition-all ${
          onClick ? 'cursor-pointer hover:border-[#fe7702]/80 hover:-translate-y-0.5' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-300 uppercase tracking-wider">{title}</p>
            <p className="text-2xl font-extrabold mt-2 tabular-nums tracking-tight">{value}</p>
            {subtitle && <p className="text-xs text-slate-300 mt-1.5">{subtitle}</p>}
          </div>
          {icon && <div className="p-2.5 rounded-xl bg-white/10 text-[#fe7702]">{icon}</div>}
        </div>
      </div>
    );
  }

  const iconBg = {
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    rose: 'bg-rose-50 text-rose-600',
    amber: 'bg-amber-50 text-amber-600',
    slate: 'bg-slate-100 text-slate-600',
  }[accent];

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs transition-all ${
        onClick ? 'cursor-pointer hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">{title}</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-2 tabular-nums tracking-tight truncate">{value}</p>
          {subtitle && <p className="text-xs text-slate-500 mt-1.5 truncate">{subtitle}</p>}
        </div>
        {icon && <div className={`p-2.5 rounded-xl shrink-0 ${iconBg}`}>{icon}</div>}
      </div>
    </div>
  );
};
