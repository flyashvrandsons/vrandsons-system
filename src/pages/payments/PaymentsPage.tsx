import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Wallet, Plus, ArrowDownLeft, ArrowUpRight, RotateCcw } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { formatDate, formatINR } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PaymentModal } from '../../components/payments/PaymentModal';

interface PaymentsPageProps {
  mode: 'Customer' | 'Supplier' | 'All';
}

interface UnifiedPaymentRow {
  id: string;
  direction: 'CustomerReceipt' | 'SupplierPayment';
  number: string;
  date: string;
  partyId: string;
  partyName: string;
  companyName: string;
  amount: number;
  paymentMode: string;
  referenceNumber: string;
  allocationText: string;
  isAdvance: boolean;
  remarks: string;
}

export const PaymentsPage: React.FC<PaymentsPageProps> = ({ mode }) => {
  const { state, deleteCustomerPayment, deleteSupplierPayment, requestConfirm } = useERP();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [modalDir, setModalDir] = useState<'CustomerReceipt' | 'SupplierPayment' | null>(null);
  const [dirFilter, setDirFilter] = useState<'All' | 'CustomerReceipt' | 'SupplierPayment'>('All');

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setModalDir(mode === 'Supplier' ? 'SupplierPayment' : 'CustomerReceipt');
      setSearchParams({});
    }
  }, [searchParams, setSearchParams, mode]);

  const rows = useMemo<UnifiedPaymentRow[]>(() => {
    const list: UnifiedPaymentRow[] = [];

    if (mode === 'Customer' || mode === 'All') {
      for (const p of state.customerPayments) {
        const party = state.parties.find((pt) => pt.id === p.partyId);
        const comp = state.companies.find((c) => c.id === party?.companyId);
        const allocText =
          p.allocations.length > 0
            ? p.allocations
                .map((a) => {
                  const inv = state.salesInvoices.find((i) => i.id === a.invoiceId);
                  return `${inv?.invoiceNumber || a.invoiceId}: ${formatINR(a.amount)}`;
                })
                .join(', ')
            : 'Advance (Unallocated)';
        list.push({
          id: p.id,
          direction: 'CustomerReceipt',
          number: p.receiptNumber,
          date: p.date,
          partyId: p.partyId,
          partyName: party?.partyName || 'Unknown',
          companyName: comp?.name || 'Other / No Company',
          amount: p.amount,
          paymentMode: p.paymentMode,
          referenceNumber: p.referenceNumber || '—',
          allocationText: allocText,
          isAdvance: p.isAdvance,
          remarks: p.remarks || '',
        });
      }
    }

    if (mode === 'Supplier' || mode === 'All') {
      for (const p of state.supplierPayments) {
        const party = state.parties.find((pt) => pt.id === p.partyId);
        const comp = state.companies.find((c) => c.id === party?.companyId);
        const allocText =
          p.allocations.length > 0
            ? p.allocations
                .map((a) => {
                  const bill = state.purchaseBills.find((b) => b.id === a.purchaseBillId);
                  return `${bill?.purchaseNumber || a.purchaseBillId}: ${formatINR(a.amount)}`;
                })
                .join(', ')
            : 'Advance (Unallocated)';
        list.push({
          id: p.id,
          direction: 'SupplierPayment',
          number: p.paymentNumber,
          date: p.date,
          partyId: p.partyId,
          partyName: party?.partyName || 'Unknown',
          companyName: comp?.name || 'Other / No Company',
          amount: p.amount,
          paymentMode: p.paymentMode,
          referenceNumber: p.referenceNumber || '—',
          allocationText: allocText,
          isAdvance: p.isAdvance,
          remarks: p.remarks || '',
        });
      }
    }

    return list
      .filter((r) => (dirFilter === 'All' ? true : r.direction === dirFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state, mode, dirFilter]);

  const columns: Column<UnifiedPaymentRow>[] = [
    {
      key: 'num',
      header: 'Receipt / Payment No.',
      sortValue: (r) => r.number,
      render: (r) => <span className="font-mono text-xs font-bold text-slate-900">{r.number}</span>,
    },
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    {
      key: 'dir',
      header: 'Type',
      sortValue: (r) => r.direction,
      render: (r) => (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
            r.direction === 'CustomerReceipt'
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-rose-50 text-rose-700'
          }`}
        >
          {r.direction === 'CustomerReceipt' ? (
            <>
              <ArrowDownLeft className="w-3 h-3" /> Received
            </>
          ) : (
            <>
              <ArrowUpRight className="w-3 h-3" /> Paid
            </>
          )}
        </span>
      ),
    },
    {
      key: 'party',
      header: 'Party & Company',
      sortValue: (r) => r.partyName,
      render: (r) => (
        <div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/parties/${r.partyId}`);
            }}
            className="font-bold text-slate-900 hover:text-blue-600 text-left"
          >
            {r.partyName}
          </button>
          <p className="text-xs text-slate-500">{r.companyName}</p>
        </div>
      ),
    },
    {
      key: 'mode',
      header: 'Mode & Ref',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-800">{r.paymentMode}</p>
          <p className="text-slate-500">{r.referenceNumber}</p>
        </div>
      ),
    },
    {
      key: 'alloc',
      header: 'Invoice / Bill Allocation',
      render: (r) => (
        <div>
          <p className="text-xs text-slate-700">{r.allocationText}</p>
          {r.isAdvance && <StatusBadge status="Active" />}
        </div>
      ),
    },
    {
      key: 'amt',
      header: 'Amount',
      align: 'right',
      sortValue: (r) => r.amount,
      render: (r) => (
        <span
          className={`font-extrabold ${
            r.direction === 'CustomerReceipt' ? 'text-emerald-700' : 'text-rose-600'
          }`}
        >
          {formatINR(r.amount)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <button
          onClick={() =>
            requestConfirm({
              title: 'Revert Payment Record',
              message: `Revert ${r.number} (${formatINR(r.amount)})? Invoice/Bill and Party balances will revert to pending.`,
              confirmLabel: 'Revert Payment',
              danger: true,
              onConfirm: () =>
                r.direction === 'CustomerReceipt'
                  ? deleteCustomerPayment(r.id)
                  : deleteSupplierPayment(r.id),
            })
          }
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 transition-colors"
          title="Revert Payment"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Revert
        </button>
      ),
    },
  ];

  const title =
    mode === 'Customer'
      ? 'Customer Payments Received'
      : mode === 'Supplier'
      ? 'Supplier Payments Made'
      : 'Complete Payment History';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Wallet className="w-6 h-6 text-blue-600" />
            {title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Customer receipts only affect Receivables; Supplier payments only affect Payables.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(mode === 'Customer' || mode === 'All') && (
            <button
              onClick={() => setModalDir('CustomerReceipt')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Record Customer Receipt
            </button>
          )}
          {(mode === 'Supplier' || mode === 'All') && (
            <button
              onClick={() => setModalDir('SupplierPayment')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Record Supplier Payment
            </button>
          )}
        </div>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => `${r.direction}_${r.id}`}
        dateAccessor={(r) => r.date}
        searchPlaceholder="Search receipt no, party, reference, invoice..."
        searchFilter={(r, q) =>
          r.number.toLowerCase().includes(q) ||
          r.partyName.toLowerCase().includes(q) ||
          r.referenceNumber.toLowerCase().includes(q) ||
          r.allocationText.toLowerCase().includes(q)
        }
        filters={
          mode === 'All' ? (
            <select
              value={dirFilter}
              onChange={(e) => setDirFilter(e.target.value as 'All' | 'CustomerReceipt' | 'SupplierPayment')}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
            >
              <option value="All">All Payments</option>
              <option value="CustomerReceipt">Customer Receipts</option>
              <option value="SupplierPayment">Supplier Payments</option>
            </select>
          ) : undefined
        }
      />

      {modalDir && (
        <PaymentModal open={Boolean(modalDir)} onClose={() => setModalDir(null)} direction={modalDir} />
      )}
    </div>
  );
};
