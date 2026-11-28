import React from 'react';
import { Printer, X } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { PurchaseBill } from '../../types/erp';
import { getPurchaseBillFinancials } from '../../utils/calculations';
import { amountToWordsINR, formatDate, formatINR, formatNumber } from '../../utils/format';

interface PurchaseBillPrintModalProps {
  bill: PurchaseBill | null;
  onClose: () => void;
}

export const PurchaseBillPrintModal: React.FC<PurchaseBillPrintModalProps> = ({ bill, onClose }) => {
  const { state } = useERP();
  if (!bill) return null;

  const { settings } = state;
  const party = state.parties.find((p) => p.id === bill.partyId);
  const company = state.companies.find((c) => c.id === bill.companyId);
  const material = state.rawMaterials.find((m) => m.id === bill.rawMaterialId);
  const fin = getPurchaseBillFinancials(state, bill);

  return (
    <div className="fixed inset-0 z-[95] bg-slate-900/60 overflow-y-auto p-4 print:p-0 print:bg-white print:static">
      <div className="max-w-4xl mx-auto bg-white rounded-3xl p-8 shadow-2xl print-container border border-slate-200">
        <div className="no-print flex items-center justify-between pb-4 mb-6 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-slate-900">Purchase Bill Voucher — {bill.purchaseNumber}</h3>
            <p className="text-xs text-slate-500">Print or export as PDF in A4 layout.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
            >
              <Printer className="w-4 h-4" /> Print / Export PDF
            </button>
            <button onClick={onClose} className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold">
              <X className="w-4 h-4" /> Close
            </button>
          </div>
        </div>

        <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">{settings.businessName}</h1>
            <p className="text-xs text-slate-600">{settings.factoryAddress}, {settings.city}, {settings.state}</p>
            <p className="text-xs text-slate-600">GSTIN: {settings.gstin} | Phone: {settings.phone}</p>
          </div>
          <div className="text-right">
            <span className="px-3 py-1 rounded-lg bg-indigo-900 text-white text-xs font-extrabold uppercase tracking-wider">
              PURCHASE BILL / GRN
            </span>
            <p className="text-xs font-mono font-bold mt-1.5">{bill.purchaseNumber}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-4 border-b border-slate-200 text-xs">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Supplier Details</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{party?.partyName}</p>
            <p className="font-semibold text-slate-700">{company ? company.name : 'Other / No Company'}</p>
            <p className="text-slate-600">{party?.city}, {party?.state} | Mobile: {party?.mobile}</p>
            {party?.gstNumber && <p className="font-semibold">GSTIN: {party.gstNumber}</p>}
          </div>
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
            <div className="flex justify-between"><span className="text-slate-500">Bill Date:</span><span className="font-semibold">{formatDate(bill.date)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Due Date:</span><span className="font-semibold">{formatDate(bill.dueDate)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Challan No:</span><span className="font-semibold">{bill.challanNumber || '-'}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Vehicle No:</span><span className="font-semibold">{bill.vehicleNumber || '-'}</span></div>
          </div>
        </div>

        <table className="w-full text-xs border-collapse my-5">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="px-3 py-2 text-left">Sr.</th>
              <th className="px-3 py-2 text-left">Raw Material</th>
              <th className="px-3 py-2 text-right">Quantity</th>
              <th className="px-3 py-2 text-center">Unit</th>
              <th className="px-3 py-2 text-right">Rate</th>
              <th className="px-3 py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody className="border border-slate-200">
            <tr>
              <td className="px-3 py-3">1</td>
              <td className="px-3 py-3 font-bold text-slate-900">{material?.name} ({material?.code})</td>
              <td className="px-3 py-3 text-right font-semibold">{formatNumber(bill.quantity, 2)}</td>
              <td className="px-3 py-3 text-center">{bill.unit}</td>
              <td className="px-3 py-3 text-right">{formatINR(bill.rate, true)} ({bill.rateUnit})</td>
              <td className="px-3 py-3 text-right font-bold">{formatINR(bill.subtotal, true)}</td>
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-6 text-xs">
          <div className="space-y-2">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-400">Amount in Words</p>
              <p className="font-semibold text-slate-900 mt-0.5">{amountToWordsINR(bill.finalAmount)}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex justify-between"><span>Paid / Debit Notes:</span><span className="font-semibold text-emerald-700">{formatINR(fin.settledAmount, true)}</span></div>
              <div className="flex justify-between font-bold"><span>Outstanding Payable:</span><span className="text-rose-600">{formatINR(fin.pendingAmount, true)}</span></div>
            </div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 space-y-1">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(bill.subtotal, true)}</span></div>
            <div className="flex justify-between"><span>Discount</span><span>- {formatINR(bill.discount, true)}</span></div>
            <div className="flex justify-between"><span>Freight / Additional</span><span>+ {formatINR(bill.freightCharges, true)}</span></div>
            <div className="flex justify-between"><span>GST ({bill.taxPercent}%)</span><span>+ {formatINR(bill.taxAmount, true)}</span></div>
            <div className="flex justify-between pt-2 border-t-2 border-slate-900 text-base font-extrabold">
              <span>Grand Total</span><span>{formatINR(bill.finalAmount, true)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
