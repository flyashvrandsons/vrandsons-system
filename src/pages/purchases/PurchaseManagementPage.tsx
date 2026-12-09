import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingCart, Plus, Printer, Wallet, Eye, RotateCcw, Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getPurchaseBillFinancials } from '../../utils/calculations';
import { formatDate, formatINR, formatNumber } from '../../utils/format';
import { DataTable, Column, DateFilterControl, DateFilterValue, EMPTY_DATE_FILTER, matchesDateFilter } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { PurchaseBillPrintModal } from '../../components/billing/PurchaseBillPrintModal';
import { PaymentModal } from '../../components/payments/PaymentModal';
import { RevertPaymentModal } from '../../components/payments/RevertPaymentModal';
import { PurchaseBill } from '../../types/erp';

interface PurchaseManagementPageProps {
  billsView?: boolean;
}

export const PurchaseManagementPage: React.FC<PurchaseManagementPageProps> = ({ billsView = false }) => {
  const { state, deleteInwardAndPurchase, requestConfirm } = useERP();
  const navigate = useNavigate();

  const [supplierFilter, setSupplierFilter] = useState('All');
  const [materialFilter, setMaterialFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [fyFilter, setFyFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(EMPTY_DATE_FILTER);

  const [detailBill, setDetailBill] = useState<PurchaseBill | null>(null);
  const [printBill, setPrintBill] = useState<PurchaseBill | null>(null);
  const [payBill, setPayBill] = useState<PurchaseBill | null>(null);
  const [revertBill, setRevertBill] = useState<PurchaseBill | null>(null);

  const rows = useMemo(() => {
    return state.purchaseBills
      .map((bill) => {
        const party = state.parties.find((p) => p.id === bill.partyId);
        const company = state.companies.find((c) => c.id === bill.companyId);
        const material = state.rawMaterials.find((m) => m.id === bill.rawMaterialId);
        const fin = getPurchaseBillFinancials(state, bill);
        return {
          bill,
          partyName: party?.partyName || 'Unknown',
          companyName: company?.name || 'Other / No Company',
          materialName: material?.name || 'Unknown',
          paid: fin.settledAmount,
          pending: fin.pendingAmount,
          status: fin.status,
        };
      })
      .filter((r) => {
        if (supplierFilter !== 'All' && r.bill.partyId !== supplierFilter) return false;
        if (materialFilter !== 'All' && r.bill.rawMaterialId !== materialFilter) return false;
        if (statusFilter !== 'All' && r.status !== statusFilter) return false;
        if (fyFilter !== 'All' && r.bill.financialYear !== fyFilter) return false;
        if (!matchesDateFilter(r.bill.date, dateFilter)) return false;
        return true;
      });
  }, [state, supplierFilter, materialFilter, statusFilter, fyFilter, dateFilter]);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: 'num', header: 'Purchase No.', sortValue: (r) => r.bill.purchaseNumber, render: (r) => <span className="font-mono text-xs font-bold text-slate-900">{r.bill.purchaseNumber}</span> },
    { key: 'date', header: 'Date', sortValue: (r) => r.bill.date, render: (r) => formatDate(r.bill.date) },
    {
      key: 'supplier',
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
    {
      key: 'mat',
      header: 'Material & Qty',
      sortValue: (r) => r.materialName,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.materialName}</p>
          <p className="text-xs text-slate-500">
            {formatNumber(r.bill.quantity, 2)} {r.bill.unit} @ {formatINR(r.bill.rate)} ({r.bill.rateUnit})
          </p>
        </div>
      ),
    },
    { key: 'total', header: 'Purchase Total', align: 'right', sortValue: (r) => r.bill.finalAmount, render: (r) => <span className="font-bold text-slate-900">{formatINR(r.bill.finalAmount)}</span> },
    { key: 'paid', header: 'Paid Amt', align: 'right', sortValue: (r) => r.paid, render: (r) => <span className="text-emerald-700 font-semibold">{formatINR(r.paid)}</span> },
    { key: 'pending', header: 'Pending', align: 'right', sortValue: (r) => r.pending, render: (r) => <span className={`font-semibold ${r.pending > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{formatINR(r.pending)}</span> },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => setDetailBill(r.bill)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50" title="View Detail">
            <Eye className="w-4 h-4" />
          </button>
          <button onClick={() => setPrintBill(r.bill)} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100" title="Print Purchase Bill">
            <Printer className="w-4 h-4" />
          </button>
          {r.pending > 0 && (
            <button onClick={() => setPayBill(r.bill)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50" title="Record Payment">
              <Wallet className="w-4 h-4" />
            </button>
          )}
          {r.paid > 0.01 && (
            <button
              onClick={() => setRevertBill(r.bill)}
              className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
              title="Revert Payment"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Purchase Bill & Inward',
                message: `Delete ${r.bill.purchaseNumber}? Linked inward stock will be rolled back.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () =>
                  deleteInwardAndPurchase(r.bill.inwardTransactionId || r.bill.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Delete Purchase Bill"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const totalPurchase = rows.reduce((s, r) => s + r.bill.finalAmount, 0);
  const totalPaid = rows.reduce((s, r) => s + r.paid, 0);
  const totalPending = rows.reduce((s, r) => s + r.pending, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ShoppingCart className="w-6 h-6 text-blue-600" />
            {billsView ? 'Purchase Bills' : 'Purchase Records'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            All raw material purchase bills linked to inward stock transactions.
          </p>
        </div>
        <button
          onClick={() => navigate('/inventory/inward?new=1')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> New Purchase / Inward
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Filtered Purchase Total</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{formatINR(totalPurchase)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Settled / Paid</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{formatINR(totalPaid)}</p>
        </div>
        <div className="bg-[#00254f] text-white rounded-2xl p-4 border-b-4 border-[#fe7702]">
          <p className="text-xs font-semibold text-slate-300 uppercase">Pending Payable</p>
          <p className="text-2xl font-extrabold text-rose-400 mt-1 tabular-nums">{formatINR(totalPending)}</p>
        </div>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.bill.id}
        onRowClick={(r) => setDetailBill(r.bill)}
        searchPlaceholder="Search bill no, supplier, material, challan..."
        searchFilter={(r, q) =>
          r.bill.purchaseNumber.toLowerCase().includes(q) ||
          r.partyName.toLowerCase().includes(q) ||
          r.materialName.toLowerCase().includes(q) ||
          r.bill.challanNumber.toLowerCase().includes(q)
        }
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <DateFilterControl value={dateFilter} onChange={setDateFilter} />
            <select value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl">
              <option value="All">All Suppliers</option>
              {state.parties.filter((p) => p.type !== 'Customer').map((p) => (
                <option key={p.id} value={p.id}>{p.partyName}</option>
              ))}
            </select>
            <select value={materialFilter} onChange={(e) => setMaterialFilter(e.target.value)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl">
              <option value="All">All Materials</option>
              {state.rawMaterials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl">
              <option value="All">All Status</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Overdue">Overdue</option>
            </select>
            <select value={fyFilter} onChange={(e) => setFyFilter(e.target.value)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl">
              <option value="All">All FY</option>
              <option value="FY 2026-27">FY 2026-27</option>
              <option value="FY 2025-26">FY 2025-26</option>
            </select>
          </div>
        }
      />

      {/* Purchase Detail Modal */}
      <Modal
        open={Boolean(detailBill)}
        onClose={() => setDetailBill(null)}
        title={`Purchase Bill Detail — ${detailBill?.purchaseNumber || ''}`}
        maxWidth="2xl"
      >
        {detailBill && (() => {
          const party = state.parties.find((p) => p.id === detailBill.partyId);
          const company = state.companies.find((c) => c.id === detailBill.companyId);
          const mat = state.rawMaterials.find((m) => m.id === detailBill.rawMaterialId);
          const fin = getPurchaseBillFinancials(state, detailBill);
          const linkedPayments = state.supplierPayments.filter((p) =>
            p.allocations.some((a) => a.purchaseBillId === detailBill.id)
          );
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">Supplier & Company</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{party?.partyName}</p>
                  <p className="text-slate-600">{company ? company.name : 'Other / No Company'}</p>
                  <p className="text-slate-500">Challan: {detailBill.challanNumber} • Vehicle: {detailBill.vehicleNumber}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">Material & Pricing</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{mat?.name}</p>
                  <p className="text-slate-600">{formatNumber(detailBill.quantity, 2)} {detailBill.unit} @ {formatINR(detailBill.rate)} ({detailBill.rateUnit})</p>
                  <p className="text-slate-500">Date: {formatDate(detailBill.date)} • Due: {formatDate(detailBill.dueDate)}</p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-slate-500">Subtotal</p><p className="font-bold text-sm">{formatINR(detailBill.subtotal)}</p></div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-slate-500">Discount / Freight</p><p className="font-bold text-sm">-{formatINR(detailBill.discount)} / +{formatINR(detailBill.freightCharges)}</p></div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-slate-500">Tax ({detailBill.taxPercent}%)</p><p className="font-bold text-sm">{formatINR(detailBill.taxAmount)}</p></div>
                <div className="p-3 rounded-xl bg-[#00254f] text-white"><p className="text-slate-300">Final Total</p><p className="font-extrabold text-sm text-[#fe7702]">{formatINR(detailBill.finalAmount)}</p></div>
              </div>

              <div className="p-3.5 rounded-2xl border border-slate-200">
                <p className="font-bold text-slate-800 mb-2">Payment History ({linkedPayments.length})</p>
                {linkedPayments.length === 0 ? (
                  <p className="text-slate-400">No supplier payments allocated yet. Outstanding Payable: {formatINR(fin.pendingAmount)}</p>
                ) : (
                  <div className="space-y-1.5">
                    {linkedPayments.map((p) => {
                      const alloc = p.allocations.find((a) => a.purchaseBillId === detailBill.id);
                      return (
                        <div key={p.id} className="flex justify-between py-1 border-b border-slate-100 last:border-0">
                          <span>{formatDate(p.date)} • {p.paymentNumber} ({p.paymentMode})</span>
                          <span className="font-bold text-emerald-700">{formatINR(alloc?.amount || 0)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => {
                    const b = detailBill;
                    setDetailBill(null);
                    setPrintBill(b);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white font-semibold"
                >
                  <Printer className="w-4 h-4" /> Print Purchase Bill
                </button>
                {fin.pendingAmount > 0 && (
                  <button
                    onClick={() => {
                      const b = detailBill;
                      setDetailBill(null);
                      setPayBill(b);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white font-semibold"
                  >
                    <Wallet className="w-4 h-4" /> Record Supplier Payment
                  </button>
                )}
                {fin.settledAmount > 0.01 && (
                  <button
                    onClick={() => {
                      const b = detailBill;
                      setDetailBill(null);
                      setRevertBill(b);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                  >
                    <RotateCcw className="w-4 h-4" /> Revert Payment
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      <PurchaseBillPrintModal bill={printBill} onClose={() => setPrintBill(null)} />
      {payBill && (
        <PaymentModal
          open={Boolean(payBill)}
          onClose={() => setPayBill(null)}
          direction="SupplierPayment"
          presetPartyId={payBill.partyId}
          presetDocId={payBill.id}
        />
      )}
      {revertBill && (
        <RevertPaymentModal
          open={Boolean(revertBill)}
          onClose={() => setRevertBill(null)}
          direction="SupplierPayment"
          partyId={revertBill.partyId}
          docId={revertBill.id}
          docNumber={revertBill.purchaseNumber}
        />
      )}
    </div>
  );
};
