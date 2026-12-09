import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Receipt, Plus, Printer, Wallet, LayoutList, Columns2, Trash2, Download, RotateCcw } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getSalesInvoiceFinancials } from '../../utils/calculations';
import { exportToCSV, formatDate, formatINR, formatNumber, getTodayISO } from '../../utils/format';
import { DataTable, Column, DateFilterControl, DateFilterValue, EMPTY_DATE_FILTER, matchesDateFilter } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { InvoicePrintModal } from '../../components/billing/InvoicePrintModal';
import { PaymentModal } from '../../components/payments/PaymentModal';
import { RevertPaymentModal } from '../../components/payments/RevertPaymentModal';
import { SalesInvoice } from '../../types/erp';

interface SalesManagementPageProps {
  invoicesView?: boolean;
}

export const SalesManagementPage: React.FC<SalesManagementPageProps> = ({ invoicesView = false }) => {
  const { state, deleteOutwardAndInvoice, requestConfirm } = useERP();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<'split' | 'table'>(invoicesView ? 'split' : 'table');
  const [customerFilter, setCustomerFilter] = useState('All');
  const [productFilter, setProductFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [fyFilter, setFyFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(EMPTY_DATE_FILTER);

  const [selectedId, setSelectedId] = useState<string>(state.salesInvoices[0]?.id || '');
  const [printInvoice, setPrintInvoice] = useState<SalesInvoice | null>(null);
  const [payInvoice, setPayInvoice] = useState<SalesInvoice | null>(null);
  const [revertInvoice, setRevertInvoice] = useState<SalesInvoice | null>(null);

  const rows = useMemo(() => {
    return state.salesInvoices
      .map((inv) => {
        const party = state.parties.find((p) => p.id === inv.partyId);
        const company = state.companies.find((c) => c.id === inv.companyId);
        const product = state.products.find((p) => p.id === inv.productId);
        const fin = getSalesInvoiceFinancials(state, inv);
        return {
          inv,
          partyName: party?.partyName || 'Unknown',
          contactPerson: party?.contactPerson || '',
          companyName: company?.name || 'Other / No Company',
          productName: product?.name || 'Unknown',
          received: fin.settledAmount,
          pending: fin.pendingAmount,
          status: fin.status,
        };
      })
      .filter((r) => {
        if (customerFilter !== 'All' && r.inv.partyId !== customerFilter) return false;
        if (productFilter !== 'All' && r.inv.productId !== productFilter) return false;
        if (statusFilter !== 'All' && r.status !== statusFilter) return false;
        if (fyFilter !== 'All' && r.inv.financialYear !== fyFilter) return false;
        if (!matchesDateFilter(r.inv.date, dateFilter)) return false;
        return true;
      });
  }, [state, customerFilter, productFilter, statusFilter, fyFilter, dateFilter]);

  const activeRow = rows.find((r) => r.inv.id === selectedId) || rows[0] || null;
  const totalOutstanding = rows.reduce((s, r) => s + r.pending, 0);
  const totalBilled = rows.reduce((s, r) => s + r.inv.finalAmount, 0);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: 'num', header: 'Invoice No.', sortValue: (r) => r.inv.invoiceNumber, render: (r) => <span className="font-mono text-xs font-bold text-slate-900">{r.inv.invoiceNumber}</span> },
    { key: 'date', header: 'Date', sortValue: (r) => r.inv.date, render: (r) => formatDate(r.inv.date) },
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
    {
      key: 'prod',
      header: 'Product & Qty',
      sortValue: (r) => r.productName,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.productName}</p>
          <p className="text-xs text-slate-500">
            {formatNumber(r.inv.quantity)} {r.inv.unit} @ {formatINR(r.inv.rate)} ({r.inv.rateUnit})
          </p>
        </div>
      ),
    },
    { key: 'total', header: 'Invoice Total', align: 'right', sortValue: (r) => r.inv.finalAmount, render: (r) => <span className="font-bold text-slate-900">{formatINR(r.inv.finalAmount)}</span> },
    { key: 'recv', header: 'Received', align: 'right', sortValue: (r) => r.received, render: (r) => <span className="text-emerald-700 font-semibold">{formatINR(r.received)}</span> },
    { key: 'pend', header: 'Outstanding', align: 'right', sortValue: (r) => r.pending, render: (r) => <span className={`font-semibold ${r.pending > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{formatINR(r.pending)}</span> },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => setPrintInvoice(r.inv)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50" title="Print / PDF">
            <Printer className="w-4 h-4" />
          </button>
          {r.pending > 0 && (
            <button onClick={() => setPayInvoice(r.inv)} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Receive Payment">
              <Wallet className="w-4 h-4" />
            </button>
          )}
          {r.received > 0.01 && (
            <button
              onClick={() => setRevertInvoice(r.inv)}
              className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
              title="Revert Payment"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Sales Invoice & Outward',
                message: `Delete ${r.inv.invoiceNumber}? Linked outward stock will be restored.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteOutwardAndInvoice(r.inv.outwardTransactionId || r.inv.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Delete"
          >
            <Trash2 className="w-4 h-4" />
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
            <Receipt className="w-6 h-6 text-blue-600" />
            {invoicesView ? 'Sales Invoices' : 'Sales Records'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Every invoice is linked to its original outward dispatch transaction. Print A4 GST/Non-GST invoices or export PDF.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200">
            <button
              onClick={() => setViewMode('split')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                viewMode === 'split' ? 'bg-[#00254f] text-white' : 'text-slate-600'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" /> Split View
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                viewMode === 'table' ? 'bg-[#00254f] text-white' : 'text-slate-600'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" /> Table
            </button>
          </div>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => {
              const headers = [
                'Invoice No.',
                'Date',
                'Due Date',
                'Customer',
                'Product',
                'Quantity',
                'Unit',
                'Rate',
                'Rate Unit',
                'GST Amount',
                'Invoice Total',
                'Received',
                'Pending',
                'Status',
                'Vehicle No.',
                'Challan No.',
              ];
              const csvRows = rows.map((r) => [
                r.inv.invoiceNumber,
                r.inv.date,
                r.inv.dueDate,
                r.partyName,
                r.productName,
                r.inv.quantity,
                r.inv.unit,
                r.inv.rate,
                r.inv.rateUnit,
                r.inv.taxAmount,
                r.inv.finalAmount,
                r.received,
                r.pending,
                r.status,
                r.inv.vehicleNumber || '',
                r.inv.challanNumber || '',
              ]);
              exportToCSV(`sales-invoices-${getTodayISO()}.csv`, headers, csvRows);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 text-xs font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Export filtered sales records to CSV (Excel compatible)"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            onClick={() => navigate('/inventory/outward?new=1')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Create Invoice
          </button>
        </div>
      </div>

      {/* Summary Banner inspired by reference screenshot */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Outstanding</p>
          <p className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">{formatINR(totalOutstanding)}</p>
          <p className="text-xs text-slate-400 mt-1">Across {rows.filter((r) => r.pending > 0).length} pending invoices</p>
        </div>
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 uppercase">Filtered Billed Sales</p>
          <p className="text-3xl font-extrabold text-blue-700 mt-1 tabular-nums">{formatINR(totalBilled)}</p>
          <p className="text-xs text-slate-400 mt-1">{rows.length} invoices in current filter</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-bold text-slate-500 uppercase px-2">Filters:</span>
        <select value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl">
          <option value="All">All Customers</option>
          {state.parties.filter((p) => p.type !== 'Supplier').map((p) => (
            <option key={p.id} value={p.id}>{p.partyName}</option>
          ))}
        </select>
        <select value={productFilter} onChange={(e) => setProductFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl">
          <option value="All">All Products</option>
          {state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl">
          <option value="All">All Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partial">Partial</option>
          <option value="Unpaid">Unpaid</option>
          <option value="Overdue">Overdue</option>
        </select>
        <select value={fyFilter} onChange={(e) => setFyFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl">
          <option value="All">All FY</option>
          <option value="FY 2026-27">FY 2026-27</option>
          <option value="FY 2025-26">FY 2025-26</option>
        </select>
        <DateFilterControl value={dateFilter} onChange={setDateFilter} />
      </div>

      {/* Reference-Inspired Dark Split Master-Detail Panel */}
      {viewMode === 'split' ? (
        <div className="bg-[#181c24] text-white rounded-3xl p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 shadow-lg">
          {/* Left list */}
          <div className="lg:col-span-5 space-y-2 max-h-[520px] overflow-y-auto pr-1">
            <div className="flex items-center justify-between px-2 pb-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Invoices ({rows.length})
              </p>
            </div>
            {rows.map((r) => {
              const isSelected = activeRow?.inv.id === r.inv.id;
              return (
                <button
                  key={r.inv.id}
                  onClick={() => setSelectedId(r.inv.id)}
                  className={`w-full text-left p-3.5 rounded-2xl flex items-center justify-between gap-3 transition-all ${
                    isSelected
                      ? 'bg-[#6b8aa6]/40 ring-1 ring-blue-400/50'
                      : 'bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-blue-600/30 text-blue-300 font-bold text-xs flex items-center justify-center shrink-0">
                      {r.partyName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{r.inv.invoiceNumber}</p>
                      <p className="text-xs text-slate-300 truncate">{r.partyName}</p>
                      <p className="text-[10px] text-slate-400">{formatDate(r.inv.date)}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-extrabold tabular-nums">{formatINR(r.inv.finalAmount)}</p>
                    <span className="inline-block mt-1">
                      <StatusBadge status={r.status} />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right detail card */}
          <div className="lg:col-span-7 bg-[#6b8aa6]/30 rounded-3xl p-6 flex flex-col justify-between border border-white/10">
            {!activeRow ? (
              <p className="text-sm text-slate-300 text-center my-auto">Select an invoice to view details.</p>
            ) : (
              <>
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-white/15">
                    <div>
                      <p className="text-xs text-slate-300 uppercase tracking-wider">Invoice Details</p>
                      <div className="flex items-center gap-2.5 mt-1">
                        <h2 className="text-2xl font-extrabold font-mono">{activeRow.inv.invoiceNumber}</h2>
                        <StatusBadge status={activeRow.status} />
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-slate-300">Company</p>
                      <p className="text-sm font-bold">{activeRow.companyName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-300">Customer</p>
                      <button
                        onClick={() => navigate(`/parties/${activeRow.inv.partyId}`)}
                        className="text-sm font-bold text-blue-300 hover:underline"
                      >
                        {activeRow.partyName}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-5">
                    <div className="bg-white/10 rounded-2xl p-4">
                      <p className="text-xs text-slate-300">Product Dispatched</p>
                      <p className="text-base font-bold mt-1">{activeRow.productName}</p>
                      <p className="text-xs text-slate-300 mt-1">
                        {formatNumber(activeRow.inv.quantity)} {activeRow.inv.unit} @ {formatINR(activeRow.inv.rate)}
                      </p>
                    </div>
                    <div className="bg-white/10 rounded-2xl p-4">
                      <p className="text-xs text-slate-300">Logistics & Challan</p>
                      <p className="text-base font-bold mt-1">{activeRow.inv.vehicleNumber || '—'}</p>
                      <p className="text-xs text-slate-300 mt-1">Challan: {activeRow.inv.challanNumber || '—'}</p>
                    </div>
                    <div className="bg-white/10 rounded-2xl p-4">
                      <p className="text-xs text-slate-300">Tax & Dates</p>
                      <p className="text-base font-bold mt-1">{formatINR(activeRow.inv.taxAmount)} GST</p>
                      <p className="text-xs text-slate-300 mt-1">Due: {formatDate(activeRow.inv.dueDate)}</p>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-6">
                    <div>
                      <p className="text-[11px] text-slate-300">Invoice Total</p>
                      <p className="text-xl font-extrabold tabular-nums">{formatINR(activeRow.inv.finalAmount)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-300">Received</p>
                      <p className="text-xl font-extrabold text-emerald-300 tabular-nums">{formatINR(activeRow.received)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-300">Balance Due</p>
                      <p className="text-xl font-extrabold text-amber-300 tabular-nums">{formatINR(activeRow.pending)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPrintInvoice(activeRow.inv)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print / PDF
                    </button>
                    {activeRow.pending > 0 && (
                      <button
                        onClick={() => setPayInvoice(activeRow.inv)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                      >
                        <Wallet className="w-3.5 h-3.5" /> Record Payment
                      </button>
                    )}
                    {activeRow.received > 0.01 && (
                      <button
                        onClick={() => setRevertInvoice(activeRow.inv)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Revert Payment
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          keyField={(r) => r.inv.id}
          onRowClick={(r) => setPrintInvoice(r.inv)}
          searchPlaceholder="Search invoice no, customer, product, challan..."
          searchFilter={(r, q) =>
            r.inv.invoiceNumber.toLowerCase().includes(q) ||
            r.partyName.toLowerCase().includes(q) ||
            r.productName.toLowerCase().includes(q) ||
            r.inv.challanNumber.toLowerCase().includes(q)
          }
        />
      )}

      <InvoicePrintModal invoice={printInvoice} onClose={() => setPrintInvoice(null)} />
      {payInvoice && (
        <PaymentModal
          open={Boolean(payInvoice)}
          onClose={() => setPayInvoice(null)}
          direction="CustomerReceipt"
          presetPartyId={payInvoice.partyId}
          presetDocId={payInvoice.id}
        />
      )}
      {revertInvoice && (
        <RevertPaymentModal
          open={Boolean(revertInvoice)}
          onClose={() => setRevertInvoice(null)}
          direction="CustomerReceipt"
          partyId={revertInvoice.partyId}
          docId={revertInvoice.id}
          docNumber={revertInvoice.invoiceNumber}
        />
      )}
    </div>
  );
};
