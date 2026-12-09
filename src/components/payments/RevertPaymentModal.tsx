import React, { useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useERP } from '../../context/ERPContext';
import { formatDate, formatINR } from '../../utils/format';

interface RevertPaymentModalProps {
  open: boolean;
  onClose: () => void;
  direction: 'CustomerReceipt' | 'SupplierPayment';
  partyId: string;
  docId?: string;
  docNumber?: string;
}

export const RevertPaymentModal: React.FC<RevertPaymentModalProps> = ({
  open,
  onClose,
  direction,
  partyId,
  docId,
  docNumber,
}) => {
  const { state, deleteCustomerPayment, deleteSupplierPayment, requestConfirm } = useERP();

  const party = state.parties.find((p) => p.id === partyId);

  const payments = useMemo(() => {
    if (!partyId) return [];
    if (direction === 'CustomerReceipt') {
      return state.customerPayments
        .filter((p) => p.partyId === partyId)
        .map((p) => {
          const isLinked = docId
            ? (p.allocations || []).some((a) => a.invoiceId === docId)
            : false;
          const allocSummary =
            (p.allocations || []).length > 0
              ? p.allocations
                  .map((a) => {
                    const inv = state.salesInvoices.find((i) => i.id === a.invoiceId);
                    return `${inv?.invoiceNumber || a.invoiceId}: ${formatINR(a.amount)}`;
                  })
                  .join(', ')
              : 'General / Party Pool Payment';
          return {
            id: p.id,
            number: p.receiptNumber,
            date: p.date,
            amount: p.amount,
            paymentMode: p.paymentMode,
            referenceNumber: p.referenceNumber || '',
            remarks: p.remarks || '',
            isLinked,
            allocSummary,
          };
        })
        .sort((a, b) => Number(b.isLinked) - Number(a.isLinked) || b.date.localeCompare(a.date));
    }

    return state.supplierPayments
      .filter((p) => p.partyId === partyId)
      .map((p) => {
        const isLinked = docId
          ? (p.allocations || []).some((a) => a.purchaseBillId === docId)
          : false;
        const allocSummary =
          (p.allocations || []).length > 0
            ? p.allocations
                .map((a) => {
                  const bill = state.purchaseBills.find((b) => b.id === a.purchaseBillId);
                  return `${bill?.purchaseNumber || a.purchaseBillId}: ${formatINR(a.amount)}`;
                })
                .join(', ')
            : 'General / Party Pool Payment';
        return {
          id: p.id,
          number: p.paymentNumber,
          date: p.date,
          amount: p.amount,
          paymentMode: p.paymentMode,
          referenceNumber: p.referenceNumber || '',
          remarks: p.remarks || '',
          isLinked,
          allocSummary,
        };
      })
      .sort((a, b) => Number(b.isLinked) - Number(a.isLinked) || b.date.localeCompare(a.date));
  }, [state, partyId, direction, docId]);

  const handleRevert = (p: (typeof payments)[number]) => {
    requestConfirm({
      title: `Revert ${p.number}?`,
      message: `Revert ${formatINR(p.amount)} (${p.paymentMode} on ${formatDate(p.date)}) for ${
        party?.partyName || 'Party'
      }? Paid amount will automatically revert to Pending/Unpaid.`,
      confirmLabel: 'Revert Payment',
      danger: true,
      onConfirm: () => {
        if (direction === 'CustomerReceipt') {
          deleteCustomerPayment(p.id);
        } else {
          deleteSupplierPayment(p.id);
        }
        if (payments.length <= 1) {
          onClose();
        }
      },
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Revert Payment — ${party?.partyName || 'Party'}`}
      subtitle={
        docNumber
          ? `Select the payment settling ${docNumber} that you want to revert.`
          : 'Select a payment record below to revert it back to pending.'
      }
      maxWidth="lg"
    >
      <div className="space-y-3 text-xs">
        {payments.length === 0 ? (
          <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-slate-500">
            No {direction === 'CustomerReceipt' ? 'customer receipts' : 'supplier payments'} found
            for this party. (Settled via Credit/Debit Notes can be removed in Accounts → Credit &
            Debit Notes.)
          </div>
        ) : (
          <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
            {payments.map((p) => (
              <div
                key={p.id}
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                  p.isLinked
                    ? 'bg-rose-50/40 border-rose-200'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{p.number}</span>
                    <span className="text-slate-500">{formatDate(p.date)}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                      {p.paymentMode}
                    </span>
                    {p.isLinked && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold text-[10px]">
                        Linked to {docNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {p.allocSummary}
                    {p.referenceNumber ? ` • Ref: ${p.referenceNumber}` : ''}
                  </p>
                  {p.remarks && <p className="text-[11px] text-slate-400">{p.remarks}</p>}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatINR(p.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRevert(p)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Revert
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
