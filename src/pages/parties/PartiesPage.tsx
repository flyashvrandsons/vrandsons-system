import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Users, Plus, Eye, Pencil, Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Party, PartyType } from '../../types/erp';
import { getPartyFinancialSummary } from '../../utils/calculations';
import { formatINR } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PartyFormModal } from '../../components/parties/PartyFormModal';

interface PartiesPageProps {
  mode?: 'All' | 'Customer' | 'Supplier';
}

export const PartiesPage: React.FC<PartiesPageProps> = ({ mode = 'All' }) => {
  const { state, deleteParty, requestConfirm } = useERP();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [typeFilter, setTypeFilter] = useState<'All' | PartyType>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<Party | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditingParty(null);
      setModalOpen(true);
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const rows = useMemo(() => {
    return state.parties
      .filter((p) => {
        if (mode === 'Customer' && p.type === 'Supplier') return false;
        if (mode === 'Supplier' && p.type === 'Customer') return false;
        if (typeFilter !== 'All' && p.type !== typeFilter) return false;
        if (statusFilter !== 'All' && p.status !== statusFilter) return false;
        return true;
      })
      .map((party) => {
        const company = state.companies.find((c) => c.id === party.companyId);
        const fin = getPartyFinancialSummary(state, party.id);
        return {
          party,
          companyName: company ? company.name : 'Other / No Company',
          receivable: fin?.outstandingReceivable ?? 0,
          payable: fin?.outstandingPayable ?? 0,
          netBalance: fin?.netBalance ?? 0,
          balanceDirection: fin?.balanceDirection ?? 'Settled',
        };
      });
  }, [state, mode, typeFilter, statusFilter]);

  type Row = (typeof rows)[number];

  const columns: Column<Row>[] = [
    {
      key: 'code',
      header: 'Party ID',
      sortValue: (r) => r.party.partyCode,
      render: (r) => <span className="font-mono text-xs font-semibold text-slate-600">{r.party.partyCode}</span>,
    },
    {
      key: 'name',
      header: 'Party Name',
      sortValue: (r) => r.party.partyName,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.party.partyName}</p>
          <p className="text-xs text-slate-500">
            {r.companyName}
            {r.party.isSampleData && (
              <span className="ml-2 text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                SAMPLE DATA
              </span>
            )}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      sortValue: (r) => r.party.type,
      render: (r) => <StatusBadge status={r.party.type} />,
    },
    {
      key: 'contact',
      header: 'Contact & City',
      sortValue: (r) => r.party.city,
      render: (r) => (
        <div>
          <p className="text-xs font-semibold text-slate-800">{r.party.mobile}</p>
          <p className="text-xs text-slate-500">
            {r.party.city}, {r.party.state}
          </p>
        </div>
      ),
    },
    {
      key: 'receivable',
      header: 'Receivable',
      align: 'right',
      sortValue: (r) => r.receivable,
      render: (r) => (
        <span className={`font-semibold ${r.receivable > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
          {formatINR(r.receivable)}
        </span>
      ),
    },
    {
      key: 'payable',
      header: 'Payable',
      align: 'right',
      sortValue: (r) => r.payable,
      render: (r) => (
        <span className={`font-semibold ${r.payable > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
          {formatINR(r.payable)}
        </span>
      ),
    },
    {
      key: 'net',
      header: 'Net Position',
      align: 'right',
      sortValue: (r) => r.netBalance,
      render: (r) => (
        <div className="text-right">
          <p
            className={`font-bold ${
              r.netBalance > 0 ? 'text-emerald-700' : r.netBalance < 0 ? 'text-rose-600' : 'text-slate-600'
            }`}
          >
            {r.netBalance > 0 ? `+${formatINR(r.netBalance)}` : formatINR(r.netBalance)}
          </p>
          <p className="text-[10px] text-slate-500">{r.balanceDirection}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.party.status,
      render: (r) => <StatusBadge status={r.party.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => navigate(`/parties/${r.party.id}`)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
            title="Open Party Profile"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setEditingParty(r.party);
              setModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
            title="Edit Party"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Party',
                message: `Are you sure you want to delete ${r.party.partyName}? Parties with transactions cannot be deleted.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteParty(r.party.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Delete Party"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const pageTitle = mode === 'Customer' ? 'Customers' : mode === 'Supplier' ? 'Suppliers' : 'All Parties';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Users className="w-6 h-6 text-blue-600" />
            {pageTitle}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Centralized Party directory. Click any party to open its full financial profile, ledgers & addresses.
          </p>
        </div>
        <button
          onClick={() => {
            setEditingParty(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Add {mode === 'All' ? 'Party' : mode}
        </button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.party.id}
        onRowClick={(r) => navigate(`/parties/${r.party.id}`)}
        dateAccessor={(r) => r.party.createdAt}
        searchPlaceholder="Search party name, code, mobile, company, city..."
        searchFilter={(r, q) =>
          r.party.partyName.toLowerCase().includes(q) ||
          r.party.partyCode.toLowerCase().includes(q) ||
          r.party.mobile.includes(q) ||
          r.companyName.toLowerCase().includes(q) ||
          r.party.city.toLowerCase().includes(q)
        }
        filters={
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'All' && (
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'All' | PartyType)}
                className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              >
                <option value="All">All Types</option>
                <option value="Customer">Customer</option>
                <option value="Supplier">Supplier</option>
                <option value="Both">Both</option>
              </select>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | 'Active' | 'Inactive')}
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        }
      />

      <PartyFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingParty={editingParty}
        defaultType={mode === 'Supplier' ? 'Supplier' : 'Customer'}
      />
    </div>
  );
};
