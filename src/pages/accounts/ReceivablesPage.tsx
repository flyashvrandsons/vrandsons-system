import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDownLeft, Printer, Wallet, User } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getSalesInvoiceFinancials } from '../../utils/calculations';
import { formatDate, formatINR, formatNumber, getTodayISO } from '../../utils/format';
import { DataTable, Column, DateFilterControl, DateFilterValue, EMPTY_DATE_FILTER, matchesDateFilter } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PaymentModal } from '../../components/payments/PaymentModal';
import { InvoicePrintModal } from '../../components/billing/InvoicePrintModal';
import { PrintModalPortal, SimpleStatementDocument } from '../../components/billing/SimpleStatementDocument';
import { SalesInvoice } from '../../types/erp';

export const ReceivablesPage: React.FC = () => {
  const { state } = useERP();
  const navigate = useNavigate();

  const [overdueOnly, setOverdueOnly] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(EMPTY_DATE_FILTER);
  const [payInv, setPayInv] = useState<SalesInvoice | null>(null);
  const [printInv, setPrintInv] = useState<SalesInvoice | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);

  const rows = useMemo(() => {
    return state.salesInvoices
      .map((inv) => {
        const party = state.parties.find((p) => p.id === inv.partyId);
        const company = state.companies.find((c) => c.id === inv.companyId);
        const fin = getSalesInvoiceFinancials(state, inv);
        return {
          inv,
          partyName: party?.partyName || 'Unknown',
          companyName: company?.name || 'Other / No Company',
          received: fin.settledAmount,
          pending: fin.pendingAmount,
          status: fin.status,
          isOverdue: fin.isOverdue,
        };
      })
      .filter((r) => r.pending > 0.01)
      .filter((r) => {
        if (overdueOnly && !r.isOverdue) return false;
        if (!matchesDateFilter(r.inv.date, dateFilter)) return false;
        return true;
      });
  }, [state, overdueOnly, dateFilter]);

  const totalOutstanding = rows.reduce((s, r) => s + r.pending, 0);
  const overdueAmount = rows.filter((r) => r.isOverdue).reduce((s, r) => s + r.pending, 0);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    {
      key: 'cust',
      header: 'Customer & Company',
      sortValue: (r) => r.partyName,
      render: (r) => (
        <div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/parties/${r.inv.partyId}`);
            }}
            className="font-bold text-slate-900 hover:text-blue-600 text-left"
          >
            {r.partyName}
          </button>
          <p className="text-xs text-slate-500">{r.companyName}</p>
        </div>
      ),
    },
    { key: 'num', header: 'Invoice No.', sortValue: (r) => r.inv.invoiceNumber, render: (r) => <span className="font-mono text-xs font-bold">{r.inv.invoiceNumber}</span> },
    { key: 'date', header: 'Invoice Date', sortValue: (r) => r.inv.date, render: (r) => formatDate(r.inv.date) },
    { key: 'due', header: 'Due Date', sortValue: (r) => r.inv.dueDate, render: (r) => <span className={r.isOverdue ? 'text-rose-600 font-semibold' : ''}>{formatDate(r.inv.dueDate)}</span> },
    { key: 'total', header: 'Total Invoice', align: 'right', sortValue: (r) => r.inv.finalAmount, render: (r) => formatINR(r.inv.finalAmount) },
    { key: 'recv', header: 'Received', align: 'right', sortValue: (r) => r.received, render: (r) => <span className="text-emerald-700">{formatINR(r.received)}</span> },
    { key: 'pend', header: 'Pending', align: 'right', sortValue: (r) => r.pending, render: (r) => <span className="font-extrabold text-rose-600">{formatINR(r.pending)}</span> },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => setPayInv(r.inv)} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> Pay
          </button>
          <button onClick={() => navigate(`/parties/${r.inv.partyId}`)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50" title="Customer Profile">
            <User className="w-4 h-4" />
          </button>
          <button onClick={() => setPrintInv(r.inv)} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100" title="Open / Print Invoice">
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
            <ArrowDownLeft className="w-6 h-6 text-emerald-600" />
            Outstanding Receivables
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Money customers owe to our business. Strictly isolated from supplier payables.
          </p>
        </div>
        <button
          onClick={() => setStatementOpen(true)}
          className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <Printer className="w-4 h-4" /> Print Receivables Statement
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#00254f] text-white rounded-2xl p-4 border-b-4 border-[#fe7702]">
          <p className="text-xs font-semibold text-slate-400 uppercase">Total Outstanding Receivables</p>
          <p className="text-2xl font-extrabold text-emerald-400 mt-1 tabular-nums">{formatINR(totalOutstanding)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Overdue Amount</p>
          <p className="text-2xl font-extrabold text-rose-600 mt-1 tabular-nums">{formatINR(overdueAmount)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Pending Invoices</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{rows.length}</p>
        </div>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.inv.id}
        searchPlaceholder="Search customer, company, invoice no..."
        searchFilter={(r, q) =>
          r.partyName.toLowerCase().includes(q) ||
          r.companyName.toLowerCase().includes(q) ||
          r.inv.invoiceNumber.toLowerCase().includes(q)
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

      {payInv && (
        <PaymentModal open={Boolean(payInv)} onClose={() => setPayInv(null)} direction="CustomerReceipt" presetPartyId={payInv.partyId} presetDocId={payInv.id} />
      )}
      <InvoicePrintModal invoice={printInv} onClose={() => setPrintInv(null)} />

      {statementOpen && (
        <PrintModalPortal
          title="Outstanding Receivables Statement"
          subtitle="Simple A4 PDF format (no logo)."
          pdfTitle={`Receivables_Statement_${getTodayISO()}`}
          onClose={() => setStatementOpen(false)}
        >
          <SimpleStatementDocument
            businessName={state.settings.businessName}
            cityLine={[state.settings.city, state.settings.state].filter(Boolean).join(', ')}
            phone={state.settings.phone}
            docNumberLabel="Statement No"
            docNumber="REC-OUTSTANDING"
            docDate={formatDate(getTodayISO())}
            partyLabel="Customer Scope"
            partyName={overdueOnly ? 'Overdue Receivables Only' : 'All Pending Customers'}
            rows={rows.map((r) => {
              const prod = state.products.find((p) => p.id === r.inv.productId);
              return {
                id: r.inv.id,
                slipNo: r.inv.challanNumber || r.inv.invoiceNumber,
                date: formatDate(r.inv.date),
                gadiNumber: r.inv.vehicleNumber || '-',
                itemName: `${r.partyName} — ${prod?.name || 'Bricks'}`,
                remark: r.isOverdue ? `Overdue (${r.inv.invoiceNumber})` : r.inv.invoiceNumber,
                qtyDisplay: `${formatNumber(r.inv.quantity)} ${r.inv.unit}`,
                rateDisplay: formatNumber(r.inv.rate, 2),
                totalAmtDisplay: formatINR(r.inv.finalAmount, true),
              };
            })}
            totalQtyDisplay={`${formatNumber(rows.reduce((s, r) => s + r.inv.quantity, 0))}`}
            totalAmtDisplay={formatINR(rows.reduce((s, r) => s + r.inv.finalAmount, 0), true)}
            summaryLines={[
              { label: 'Total Invoice Amount :', value: formatINR(rows.reduce((s, r) => s + r.inv.finalAmount, 0), true) },
              { label: 'Total Paid Amount :', value: formatINR(rows.reduce((s, r) => s + r.received, 0), true) },
              { label: 'Total Pending Amount :', value: formatINR(totalOutstanding, true), bold: true },
            ]}
          />
        </PrintModalPortal>
      )}
    </div>
  );
};
