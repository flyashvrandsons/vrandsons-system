import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Printer, Wallet, User } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getPurchaseBillFinancials } from '../../utils/calculations';
import { formatDate, formatINR, formatNumber, getTodayISO } from '../../utils/format';
import { DataTable, Column, DateFilterControl, DateFilterValue, EMPTY_DATE_FILTER, matchesDateFilter } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PaymentModal } from '../../components/payments/PaymentModal';
import { PurchaseBillPrintModal } from '../../components/billing/PurchaseBillPrintModal';
import { PrintModalPortal, SimpleStatementDocument } from '../../components/billing/SimpleStatementDocument';
import { PurchaseBill } from '../../types/erp';

export const PayablesPage: React.FC = () => {
  const { state } = useERP();
  const navigate = useNavigate();

  const [overdueOnly, setOverdueOnly] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(EMPTY_DATE_FILTER);
  const [payBill, setPayBill] = useState<PurchaseBill | null>(null);
  const [printBill, setPrintBill] = useState<PurchaseBill | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);

  const rows = useMemo(() => {
    return state.purchaseBills
      .map((bill) => {
        const party = state.parties.find((p) => p.id === bill.partyId);
        const company = state.companies.find((c) => c.id === bill.companyId);
        const fin = getPurchaseBillFinancials(state, bill);
        return {
          bill,
          partyName: party?.partyName || 'Unknown',
          companyName: company?.name || 'Other / No Company',
          paid: fin.settledAmount,
          pending: fin.pendingAmount,
          status: fin.status,
          isOverdue: fin.isOverdue,
        };
      })
      .filter((r) => r.pending > 0.01)
      .filter((r) => {
        if (overdueOnly && !r.isOverdue) return false;
        if (!matchesDateFilter(r.bill.date, dateFilter)) return false;
        return true;
      });
  }, [state, overdueOnly, dateFilter]);

  const totalPayable = rows.reduce((s, r) => s + r.pending, 0);
  const overdueAmt = rows.filter((r) => r.isOverdue).reduce((s, r) => s + r.pending, 0);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    {
      key: 'supp',
      header: 'Supplier & Company',
      sortValue: (r) => r.partyName,
      render: (r) => (
        <div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/parties/${r.bill.partyId}`);
            }}
            className="font-bold text-slate-900 hover:text-blue-600 text-left"
          >
            {r.partyName}
          </button>
          <p className="text-xs text-slate-500">{r.companyName}</p>
        </div>
      ),
    },
    { key: 'num', header: 'Purchase No.', sortValue: (r) => r.bill.purchaseNumber, render: (r) => <span className="font-mono text-xs font-bold">{r.bill.purchaseNumber}</span> },
    { key: 'date', header: 'Purchase Date', sortValue: (r) => r.bill.date, render: (r) => formatDate(r.bill.date) },
    { key: 'due', header: 'Due Date', sortValue: (r) => r.bill.dueDate, render: (r) => <span className={r.isOverdue ? 'text-rose-600 font-semibold' : ''}>{formatDate(r.bill.dueDate)}</span> },
    { key: 'total', header: 'Purchase Total', align: 'right', sortValue: (r) => r.bill.finalAmount, render: (r) => formatINR(r.bill.finalAmount) },
    { key: 'paid', header: 'Amount Paid', align: 'right', sortValue: (r) => r.paid, render: (r) => <span className="text-emerald-700">{formatINR(r.paid)}</span> },
    { key: 'pend', header: 'Pending Payable', align: 'right', sortValue: (r) => r.pending, render: (r) => <span className="font-extrabold text-rose-600">{formatINR(r.pending)}</span> },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => setPayBill(r.bill)} className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold inline-flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> Pay
          </button>
          <button onClick={() => navigate(`/parties/${r.bill.partyId}`)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50" title="Supplier Profile">
            <User className="w-4 h-4" />
          </button>
          <button onClick={() => setPrintBill(r.bill)} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100" title="Print Bill">
            <Printer className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ArrowUpRight className="w-6 h-6 text-rose-600" />
            Outstanding Payables
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Money our business owes to suppliers. Strictly isolated from customer receivables.
          </p>
        </div>
        <button
          onClick={() => setStatementOpen(true)}
          className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <Printer className="w-4 h-4" /> Print Payables Statement
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#00254f] text-white rounded-2xl p-4 border-b-4 border-[#fe7702]">
          <p className="text-xs font-semibold text-slate-400 uppercase">Total Outstanding Payables</p>
          <p className="text-2xl font-extrabold text-rose-400 mt-1 tabular-nums">{formatINR(totalPayable)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Overdue Payables</p>
          <p className="text-2xl font-extrabold text-rose-600 mt-1 tabular-nums">{formatINR(overdueAmt)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Pending Purchase Bills</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{rows.length}</p>
        </div>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.bill.id}
        searchPlaceholder="Search supplier, company, bill no..."
        searchFilter={(r, q) =>
          r.partyName.toLowerCase().includes(q) ||
          r.companyName.toLowerCase().includes(q) ||
          r.bill.purchaseNumber.toLowerCase().includes(q)
        }
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <DateFilterControl value={dateFilter} onChange={setDateFilter} />
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} className="rounded text-rose-600" />
              Overdue Only
            </label>
          </div>
        }
      />

      {payBill && (
        <PaymentModal open={Boolean(payBill)} onClose={() => setPayBill(null)} direction="SupplierPayment" presetPartyId={payBill.partyId} presetDocId={payBill.id} />
      )}
      <PurchaseBillPrintModal bill={printBill} onClose={() => setPrintBill(null)} />

      {statementOpen && (
        <PrintModalPortal
          title="Outstanding Payables Statement"
          subtitle="Simple A4 PDF format (no logo)."
          pdfTitle={`Payables_Statement_${getTodayISO()}`}
          onClose={() => setStatementOpen(false)}
        >
          <SimpleStatementDocument
            businessName={state.settings.businessName}
            cityLine={[state.settings.city, state.settings.state].filter(Boolean).join(', ')}
            phone={state.settings.phone}
            docNumberLabel="Statement No"
            docNumber="PAY-OUTSTANDING"
            docDate={formatDate(getTodayISO())}
            partyLabel="Supplier Scope"
            partyName={overdueOnly ? 'Overdue Payables Only' : 'All Pending Suppliers'}
            rows={rows.map((r) => {
              const mat =
                state.products.find((p) => p.id === r.bill.rawMaterialId) ||
                state.rawMaterials.find((m) => m.id === r.bill.rawMaterialId);
              const dec = r.bill.unit === 'TON' ? 2 : 0;
              return {
                id: r.bill.id,
                slipNo: r.bill.challanNumber || r.bill.purchaseNumber,
                date: formatDate(r.bill.date),
                gadiNumber: r.bill.vehicleNumber || '-',
                itemName: `${r.partyName} — ${mat?.name || 'Material'}`,
                remark: r.isOverdue ? `Overdue (${r.bill.purchaseNumber})` : r.bill.purchaseNumber,
                qtyDisplay: `${formatNumber(r.bill.quantity, dec)} ${r.bill.unit}`,
                rateDisplay: formatNumber(r.bill.rate, 2),
                totalAmtDisplay: formatINR(r.bill.finalAmount, true),
              };
            })}
            totalQtyDisplay={`${formatNumber(rows.reduce((s, r) => s + r.bill.quantity, 0), 2)}`}
            totalAmtDisplay={formatINR(rows.reduce((s, r) => s + r.bill.finalAmount, 0), true)}
            summaryLines={[
              { label: 'Total Bill Amount :', value: formatINR(rows.reduce((s, r) => s + r.bill.finalAmount, 0), true) },
              { label: 'Total Paid Amount :', value: formatINR(rows.reduce((s, r) => s + r.paid, 0), true) },
              { label: 'Total Pending Amount :', value: formatINR(totalPayable, true), bold: true },
            ]}
          />
        </PrintModalPortal>
      )}
    </div>
  );
};
