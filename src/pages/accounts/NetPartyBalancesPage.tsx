import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Scale, Info } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getPartyFinancialSummary, PartyFinancialSummary } from '../../utils/calculations';
import { formatDate, formatINR } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';

interface NetPartyBalancesPageProps {
  overviewMode?: boolean;
}

export const NetPartyBalancesPage: React.FC<NetPartyBalancesPageProps> = ({ overviewMode = false }) => {
  const { state } = useERP();
  const navigate = useNavigate();

  const [filterMode, setFilterMode] = useState<
    'All' | 'Net Receivable' | 'Net Payable' | 'Zero' | 'Customer' | 'Supplier' | 'Both'
  >('All');

  const summaries = useMemo(() => {
    return state.parties
      .map((p) => {
        const fin = getPartyFinancialSummary(state, p.id)!;
        const company = state.companies.find((c) => c.id === p.companyId);
        return {
          ...fin,
          companyName: company ? company.name : 'Other / No Company',
        };
      })
      .filter((s) => {
        if (filterMode === 'Net Receivable') return s.netBalance > 0.01;
        if (filterMode === 'Net Payable') return s.netBalance < -0.01;
        if (filterMode === 'Zero') return Math.abs(s.netBalance) <= 0.01;
        if (filterMode === 'Customer') return s.party.type === 'Customer';
        if (filterMode === 'Supplier') return s.party.type === 'Supplier';
        if (filterMode === 'Both') return s.party.type === 'Both';
        return true;
      });
  }, [state, filterMode]);

  const totalReceivable = summaries.reduce((s, r) => s + r.outstandingReceivable, 0);
  const totalPayable = summaries.reduce((s, r) => s + r.outstandingPayable, 0);
  const netPosition = totalReceivable - totalPayable;

  type Row = PartyFinancialSummary & { companyName: string };
  const columns: Column<Row>[] = [
    {
      key: 'party',
      header: 'Party Name',
      sortValue: (r) => r.party.partyName,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.party.partyName}</p>
          <p className="text-xs text-slate-500">{r.party.partyCode} • {r.party.city}</p>
        </div>
      ),
    },
    { key: 'company', header: 'Company', sortValue: (r) => r.companyName, render: (r) => <span className="text-xs font-medium">{r.companyName}</span> },
    { key: 'type', header: 'Party Type', sortValue: (r) => r.party.type, render: (r) => <StatusBadge status={r.party.type} /> },
    {
      key: 'rec',
      header: 'Total Receivable',
      align: 'right',
      sortValue: (r) => r.outstandingReceivable,
      render: (r) => (
        <span className={`font-bold ${r.outstandingReceivable > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
          {formatINR(r.outstandingReceivable)}
        </span>
      ),
    },
    {
      key: 'pay',
      header: 'Total Payable',
      align: 'right',
      sortValue: (r) => r.outstandingPayable,
      render: (r) => (
        <span className={`font-bold ${r.outstandingPayable > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
          {formatINR(r.outstandingPayable)}
        </span>
      ),
    },
    {
      key: 'net',
      header: 'Net Balance',
      align: 'right',
      sortValue: (r) => r.netBalance,
      render: (r) => (
        <span
          className={`font-extrabold ${
            r.netBalance > 0 ? 'text-emerald-700' : r.netBalance < 0 ? 'text-rose-600' : 'text-slate-700'
          }`}
        >
          {r.netBalance > 0 ? `+${formatINR(r.netBalance)}` : formatINR(r.netBalance)}
        </span>
      ),
    },
    {
      key: 'dir',
      header: 'Balance Direction',
      sortValue: (r) => r.balanceDirection,
      render: (r) => (
        <div>
          <StatusBadge status={r.balanceDirection} />
          <p className="text-[11px] text-slate-500 mt-0.5">
            {r.netBalance > 0
              ? 'Party owes us'
              : r.netBalance < 0
              ? 'We owe the party'
              : r.outstandingReceivable > 0
              ? 'Both accounts have open bills'
              : 'Net Position Zero'}
          </p>
        </div>
      ),
    },
    {
      key: 'last',
      header: 'Last Transaction',
      sortValue: (r) => r.lastTransactionDate || '',
      render: (r) => (r.lastTransactionDate ? formatDate(r.lastTransactionDate) : '—'),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
          <Scale className="w-6 h-6 text-blue-600" />
          {overviewMode ? 'Party Account Overview' : 'Net Party Balances'}
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Financial summary across all Customers, Suppliers, and Both parties. Click any party to open its full account profile.
        </p>
      </div>

      {/* Important Separation Notice */}
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-xs text-slate-700">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold text-slate-900">Financial Summary Only — Receivable & Payable Accounts Remain Separate</p>
          <p className="mt-0.5">
            Net Balance = Outstanding Receivable − Outstanding Payable. A zero net balance (e.g. ₹30,000 Receivable and ₹30,000 Payable) does not mean original invoices or bills are paid; both original accounts stay open until settled independently.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-emerald-200">
          <p className="text-xs font-bold uppercase text-emerald-700">Total Outstanding Receivable</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{formatINR(totalReceivable)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-rose-200">
          <p className="text-xs font-bold uppercase text-rose-700">Total Outstanding Payable</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{formatINR(totalPayable)}</p>
        </div>
        <div className="bg-[#00254f] text-white rounded-2xl p-4 border-b-4 border-[#fe7702]">
          <p className="text-xs font-bold uppercase text-[#fe7702]">Net Business Position</p>
          <p className={`text-2xl font-extrabold mt-1 tabular-nums ${netPosition >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {netPosition >= 0 ? `${formatINR(netPosition)} Net Receivable` : `${formatINR(Math.abs(netPosition))} Net Payable`}
          </p>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {(
          ['All', 'Net Receivable', 'Net Payable', 'Zero', 'Customers', 'Suppliers', 'Both'] as const
        ).map((pill) => {
          const val = pill === 'Customers' ? 'Customer' : pill === 'Suppliers' ? 'Supplier' : pill;
          const active = filterMode === val;
          return (
            <button
              key={pill}
              onClick={() => setFilterMode(val)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                active
                  ? 'bg-[#00254f] text-white border-[#00254f]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {pill === 'Zero' ? 'Zero Net Balance' : pill}
            </button>
          );
        })}
      </div>

      <DataTable
        data={summaries}
        columns={columns}
        keyField={(r) => r.party.id}
        onRowClick={(r) => navigate(`/parties/${r.party.id}`)}
        dateAccessor={(r) => r.lastTransactionDate || ''}
        searchPlaceholder="Search party name, company, city..."
        searchFilter={(r, q) =>
          r.party.partyName.toLowerCase().includes(q) ||
          r.companyName.toLowerCase().includes(q) ||
          r.party.city.toLowerCase().includes(q)
        }
      />
    </div>
  );
};
