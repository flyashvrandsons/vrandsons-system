import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileDiff, Plus, Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { AdjustmentNote, AdjustmentType } from '../../types/erp';
import { formatDate, formatINR, getTodayISO } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';

export const AdjustmentsPage: React.FC = () => {
  const { state, createAdjustment, deleteAdjustment, requestConfirm } = useERP();
  const navigate = useNavigate();

  const [modalOpen, setModalOpen] = useState(false);
  const [date, setDate] = useState(getTodayISO());
  const [partyId, setPartyId] = useState(state.parties[0]?.id || '');
  const [type, setType] = useState<AdjustmentType>('Credit Note');
  const [referenceType, setReferenceType] = useState<'Sales Invoice' | 'Purchase Bill' | 'General'>('Sales Invoice');
  const [referenceId, setReferenceId] = useState<string>('');
  const [amount, setAmount] = useState<number>(0);
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');

  const partyInvoices = useMemo(
    () => state.salesInvoices.filter((i) => i.partyId === partyId),
    [state.salesInvoices, partyId]
  );
  const partyBills = useMemo(
    () => state.purchaseBills.filter((b) => b.partyId === partyId),
    [state.purchaseBills, partyId]
  );

  const openNew = () => {
    setDate(getTodayISO());
    setPartyId(state.parties[0]?.id || '');
    setType('Credit Note');
    setReferenceType('Sales Invoice');
    setReferenceId('');
    setAmount(0);
    setReason('');
    setRemarks('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyId || amount <= 0 || !reason.trim()) return;
    const ok = createAdjustment({
      date,
      partyId,
      type,
      referenceType,
      referenceId: referenceType === 'General' ? null : referenceId || null,
      amount: Number(amount),
      reason: reason.trim(),
      remarks: remarks.trim() || undefined,
    });
    if (ok) setModalOpen(false);
  };

  const rows = useMemo(() => {
    return state.adjustments.map((a) => {
      const party = state.parties.find((p) => p.id === a.partyId);
      let refNum = 'General Adjustment';
      if (a.referenceType === 'Sales Invoice' && a.referenceId) {
        refNum = state.salesInvoices.find((i) => i.id === a.referenceId)?.invoiceNumber || 'Invoice';
      } else if (a.referenceType === 'Purchase Bill' && a.referenceId) {
        refNum = state.purchaseBills.find((b) => b.id === a.referenceId)?.purchaseNumber || 'Purchase Bill';
      }
      return { a, partyName: party?.partyName || 'Unknown', refNum };
    });
  }, [state]);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: 'num', header: 'Adjustment No.', sortValue: (r) => r.a.adjustmentNumber, render: (r) => <span className="font-mono text-xs font-bold">{r.a.adjustmentNumber}</span> },
    { key: 'date', header: 'Date', sortValue: (r) => r.a.date, render: (r) => formatDate(r.a.date) },
    {
      key: 'party',
      header: 'Party',
      sortValue: (r) => r.partyName,
      render: (r) => (
        <button onClick={() => navigate(`/parties/${r.a.partyId}`)} className="font-bold text-slate-900 hover:text-blue-600">
          {r.partyName}
        </button>
      ),
    },
    { key: 'type', header: 'Type', sortValue: (r) => r.a.type, render: (r) => <StatusBadge status={r.a.type} /> },
    { key: 'ref', header: 'Reference Doc', render: (r) => <span className="font-mono text-xs text-slate-700">{r.refNum}</span> },
    { key: 'reason', header: 'Reason', render: (r) => <span className="text-xs">{r.a.reason}</span> },
    { key: 'amt', header: 'Amount', align: 'right', sortValue: (r) => r.a.amount, render: (r) => <span className="font-extrabold text-slate-900">{formatINR(r.a.amount)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <button
          onClick={() =>
            requestConfirm({
              title: 'Delete Adjustment Note',
              message: `Delete ${r.a.adjustmentNumber}? Party balances will be recalculated.`,
              confirmLabel: 'Delete',
              danger: true,
              onConfirm: () => deleteAdjustment(r.a.id),
            })
          }
          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <FileDiff className="w-6 h-6 text-blue-600" />
            Credit Notes, Debit Notes & Adjustments
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Controlled adjustments only. Credit Notes reduce Customer Receivables; Debit Notes reduce Supplier Payables.
          </p>
        </div>
        <button onClick={openNew} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
          <Plus className="w-4 h-4" /> Record Credit / Debit Note
        </button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.a.id}
        dateAccessor={(r) => r.a.date}
        searchPlaceholder="Search adjustment no, party, reference, reason..."
        searchFilter={(r, q) =>
          r.a.adjustmentNumber.toLowerCase().includes(q) ||
          r.partyName.toLowerCase().includes(q) ||
          r.refNum.toLowerCase().includes(q) ||
          r.a.reason.toLowerCase().includes(q)
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Credit / Debit Note" maxWidth="lg">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Adjustment Type *</label>
              <select
                value={type}
                onChange={(e) => {
                  const t = e.target.value as AdjustmentType;
                  setType(t);
                  setReferenceType(t === 'Credit Note' ? 'Sales Invoice' : 'Purchase Bill');
                  setReferenceId('');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="Credit Note">Credit Note (Reduces Customer Receivable)</option>
                <option value="Debit Note">Debit Note (Reduces Supplier Payable)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Party *</label>
              <select
                required
                value={partyId}
                onChange={(e) => {
                  setPartyId(e.target.value);
                  setReferenceId('');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                {state.parties.map((p) => <option key={p.id} value={p.id}>{p.partyName} ({p.type})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reference Type</label>
              <select
                value={referenceType}
                onChange={(e) => {
                  setReferenceType(e.target.value as AdjustmentNote['referenceType']);
                  setReferenceId('');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                {type === 'Credit Note' ? (
                  <option value="Sales Invoice">Sales Invoice</option>
                ) : (
                  <option value="Purchase Bill">Purchase Bill</option>
                )}
                <option value="General">General Account Adjustment</option>
              </select>
            </div>
            {referenceType !== 'General' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Link {referenceType}
                </label>
                <select value={referenceId} onChange={(e) => setReferenceId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                  <option value="">-- Select Document --</option>
                  {referenceType === 'Sales Invoice'
                    ? partyInvoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} ({formatINR(i.finalAmount)})</option>)
                    : partyBills.map((b) => <option key={b.id} value={b.id}>{b.purchaseNumber} ({formatINR(b.finalAmount)})</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (INR) *</label>
              <input type="number" required min={1} step="0.01" value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl font-bold" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reason *</label>
              <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Transit breakage allowance / moisture deduction" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
              <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl">Save Adjustment</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
