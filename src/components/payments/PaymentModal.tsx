import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { useERP } from '../../context/ERPContext';
import { PaymentMode } from '../../types/erp';
import { getPurchaseBillFinancials, getSalesInvoiceFinancials, round2 } from '../../utils/calculations';
import { formatDate, formatINR, getTodayISO } from '../../utils/format';

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  direction: 'CustomerReceipt' | 'SupplierPayment';
  presetPartyId?: string;
  presetDocId?: string; // invoiceId or purchaseBillId
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  open,
  onClose,
  direction,
  presetPartyId,
  presetDocId,
}) => {
  const { state, createCustomerPayment, createSupplierPayment, addToast } = useERP();

  const [partyId, setPartyId] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [amount, setAmount] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Bank Transfer');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [isAdvance, setIsAdvance] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, number>>({});

  const eligibleParties = useMemo(() => {
    return state.parties.filter((p) =>
      direction === 'CustomerReceipt'
        ? p.type === 'Customer' || p.type === 'Both'
        : p.type === 'Supplier' || p.type === 'Both'
    );
  }, [state.parties, direction]);

  const pendingDocs = useMemo(() => {
    if (!partyId) return [];
    if (direction === 'CustomerReceipt') {
      return state.salesInvoices
        .filter((inv) => inv.partyId === partyId)
        .map((inv) => {
          const fin = getSalesInvoiceFinancials(state, inv);
          return {
            id: inv.id,
            number: inv.invoiceNumber,
            date: inv.date,
            total: inv.finalAmount,
            pending: fin.pendingAmount,
            status: fin.status,
          };
        })
        .filter((d) => d.pending > 0.01);
    } else {
      return state.purchaseBills
        .filter((bill) => bill.partyId === partyId)
        .map((bill) => {
          const fin = getPurchaseBillFinancials(state, bill);
          return {
            id: bill.id,
            number: bill.purchaseNumber,
            date: bill.date,
            total: bill.finalAmount,
            pending: fin.pendingAmount,
            status: fin.status,
          };
        })
        .filter((d) => d.pending > 0.01);
    }
  }, [state, partyId, direction]);

  useEffect(() => {
    if (!open) return;
    const pId = presetPartyId || eligibleParties[0]?.id || '';
    setPartyId(pId);
    setDate(getTodayISO());
    setPaymentMode('Bank Transfer');
    setReferenceNumber('');
    setRemarks('');
    setIsAdvance(false);

    if (presetDocId) {
      const targetDoc =
        direction === 'CustomerReceipt'
          ? state.salesInvoices.find((i) => i.id === presetDocId)
          : state.purchaseBills.find((b) => b.id === presetDocId);
      if (targetDoc) {
        const pending =
          direction === 'CustomerReceipt'
            ? getSalesInvoiceFinancials(state, targetDoc as any).pendingAmount
            : getPurchaseBillFinancials(state, targetDoc as any).pendingAmount;
        setPartyId(targetDoc.partyId);
        setAmount(pending);
        setAllocMap({ [presetDocId]: pending });
        return;
      }
    }
    setAmount(0);
    setAllocMap({});
  }, [open, presetPartyId, presetDocId, direction, eligibleParties, state]);

  const allocatedTotal = useMemo(
    () => round2(Object.values(allocMap).reduce((s, v) => s + (Number(v) || 0), 0)),
    [allocMap]
  );

  const handleAutoAllocate = () => {
    let remaining = Number(amount) || 0;
    const next: Record<string, number> = {};
    for (const doc of pendingDocs) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, doc.pending);
      if (take > 0) {
        next[doc.id] = round2(take);
        remaining = round2(remaining - take);
      }
    }
    setAllocMap(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyId || amount <= 0) {
      addToast({ type: 'error', title: 'Enter a valid party and amount' });
      return;
    }

    if (!isAdvance && allocatedTotal > amount + 0.01) {
      addToast({ type: 'error', title: 'Allocated total cannot exceed payment amount' });
      return;
    }

    const entries = Object.entries(allocMap).filter(([, val]) => val > 0);
    const hasUnallocated = amount - allocatedTotal > 0.01;

    if (direction === 'CustomerReceipt') {
      const ok = createCustomerPayment({
        date,
        partyId,
        amount: round2(amount),
        paymentMode,
        referenceNumber: referenceNumber.trim() || undefined,
        isAdvance: isAdvance || hasUnallocated || entries.length === 0,
        allocations: isAdvance ? [] : entries.map(([invoiceId, val]) => ({ invoiceId, amount: round2(val) })),
        remarks: remarks.trim() || undefined,
      });
      if (ok) onClose();
    } else {
      const ok = createSupplierPayment({
        date,
        partyId,
        amount: round2(amount),
        paymentMode,
        referenceNumber: referenceNumber.trim() || undefined,
        isAdvance: isAdvance || hasUnallocated || entries.length === 0,
        allocations: isAdvance ? [] : entries.map(([purchaseBillId, val]) => ({ purchaseBillId, amount: round2(val) })),
        remarks: remarks.trim() || undefined,
      });
      if (ok) onClose();
    }
  };

  const selectedParty = state.parties.find((p) => p.id === partyId);
  const company = state.companies.find((c) => c.id === selectedParty?.companyId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={direction === 'CustomerReceipt' ? 'Record Customer Payment Received' : 'Record Supplier Payment Made'}
      subtitle={
        direction === 'CustomerReceipt'
          ? 'Affects only Receivable ledger. Never offsets supplier payables.'
          : 'Affects only Payable ledger. Never offsets customer receivables.'
      }
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {direction === 'CustomerReceipt' ? 'Customer / Party *' : 'Supplier / Party *'}
            </label>
            <select
              required
              value={partyId}
              onChange={(e) => {
                setPartyId(e.target.value);
                setAllocMap({});
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            >
              <option value="">-- Select Party --</option>
              {eligibleParties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.partyName} ({p.type})
                </option>
              ))}
            </select>
            {company && <p className="text-[11px] text-slate-500 mt-1">Company: {company.name}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Date *</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (INR) *</label>
            <input
              type="number"
              required
              min={1}
              step="0.01"
              value={amount || ''}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-bold border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Mode *</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            >
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cheque">Cheque</option>
              <option value="Aangadiyu">Aangadiyu</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reference / UTR / Cheque No.</label>
            <input
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Optional"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isAdvance}
              onChange={(e) => {
                setIsAdvance(e.target.checked);
                if (e.target.checked) setAllocMap({});
              }}
              className="rounded border-slate-300 text-blue-600"
            />
            Record as Advance Payment (without invoice/bill allocation)
          </label>
          {!isAdvance && pendingDocs.length > 0 && (
            <button
              type="button"
              onClick={handleAutoAllocate}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Auto-Allocate FIFO
            </button>
          )}
        </div>

        {!isAdvance && (
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                {direction === 'CustomerReceipt' ? 'Allocate to Pending Sales Invoices' : 'Allocate to Pending Purchase Bills'}
              </span>
              <span className="text-xs font-semibold text-slate-600">
                Allocated: {formatINR(allocatedTotal)} / {formatINR(amount || 0)}
              </span>
            </div>
            {pendingDocs.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">
                No pending {direction === 'CustomerReceipt' ? 'invoices' : 'bills'} for this party. Payment will be recorded as Advance.
              </p>
            ) : (
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                {pendingDocs.map((doc) => (
                  <div key={doc.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{doc.number}</p>
                      <p className="text-slate-500">
                        {formatDate(doc.date)} • Total {formatINR(doc.total)} • Pending{' '}
                        <span className="font-semibold text-rose-600">{formatINR(doc.pending)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const fill = Math.min(doc.pending, Math.max(0, (amount || 0) - allocatedTotal + (allocMap[doc.id] || 0)));
                          setAllocMap((prev) => ({ ...prev, [doc.id]: fill > 0 ? fill : doc.pending }));
                          if (!amount) setAmount(doc.pending);
                        }}
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700"
                      >
                        Full
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={doc.pending}
                        step="0.01"
                        value={allocMap[doc.id] || ''}
                        onChange={(e) => {
                          const val = Math.min(doc.pending, Math.max(0, Number(e.target.value) || 0));
                          setAllocMap((prev) => ({ ...prev, [doc.id]: val }));
                        }}
                        placeholder="0"
                        className="w-28 px-2.5 py-1.5 text-right border border-slate-200 rounded-lg font-semibold"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
          <input
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Notes about payment"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium bg-slate-100 rounded-xl">
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl"
          >
            Save Payment
          </button>
        </div>
      </form>
    </Modal>
  );
};
