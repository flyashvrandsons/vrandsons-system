import React from 'react';
import { Printer, X } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { SalesInvoice } from '../../types/erp';
import { getPartyFinancialSummary, getSalesInvoiceFinancials } from '../../utils/calculations';
import { amountToWordsINR, formatDate, formatINR, formatNumber } from '../../utils/format';

interface InvoicePrintModalProps {
  invoice: SalesInvoice | null;
  onClose: () => void;
}

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({ invoice, onClose }) => {
  const { state } = useERP();
  if (!invoice) return null;

  const { settings } = state;
  const party = state.parties.find((p) => p.id === invoice.partyId);
  const company = state.companies.find((c) => c.id === invoice.companyId);
  const product = state.products.find((p) => p.id === invoice.productId);
  const shipAddr = state.partyAddresses.find((a) => a.id === invoice.deliveryAddressId);
  const defaultAddr =
    state.partyAddresses.find((a) => a.partyId === invoice.partyId && a.isDefault) ||
    state.partyAddresses.find((a) => a.partyId === invoice.partyId);
  const billAddr = defaultAddr || shipAddr;
  const fin = getSalesInvoiceFinancials(state, invoice);
  const partyFin = party ? getPartyFinancialSummary(state, party.id) : null;
  const previousOutstanding = Math.max(0, (partyFin?.outstandingReceivable ?? 0) - fin.pendingAmount);

  const isGst = settings.gstEnabled && invoice.gstMode !== 'NONE' && invoice.taxPercent > 0;

  return (
    <div className="fixed inset-0 z-[95] bg-slate-900/60 overflow-y-auto p-4 print:p-0 print:bg-white print:static">
      <div className="max-w-4xl mx-auto bg-white rounded-3xl p-8 shadow-2xl print-container border border-slate-200">
        {/* Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-slate-900">A4 Invoice Preview — {invoice.invoiceNumber}</h3>
            <p className="text-xs text-slate-500">Use Print / Save as PDF for A4 export without admin navigation.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Printer className="w-4 h-4" /> Print / Export PDF
            </button>
            <button
              onClick={onClose}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              <X className="w-4 h-4" /> Close
            </button>
          </div>
        </div>

        {/* Invoice Header */}
        <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center font-extrabold text-lg shrink-0">
              {settings.businessName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">{settings.businessName}</h1>
              <p className="text-xs text-slate-600">
                {settings.factoryAddress}, {settings.city}, {settings.state} - {settings.pinCode}
              </p>
              <p className="text-xs text-slate-600">
                Mobile: {settings.phone} | Email: {settings.email}
              </p>
              {settings.gstin && isGst && (
                <p className="text-xs font-bold text-slate-800 mt-0.5">GSTIN: {settings.gstin}</p>
              )}
            </div>
          </div>
          <div className="text-right">
            <span className="inline-block px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-extrabold tracking-widest uppercase">
              {isGst ? 'TAX INVOICE' : 'SALES INVOICE'}
            </span>
            <p className="text-xs text-slate-500 mt-1.5">Original for Recipient</p>
          </div>
        </div>

        {/* Invoice Meta + Bill To + Ship To */}
        <div className="grid grid-cols-3 gap-4 py-4 border-b border-slate-200 text-xs">
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase text-slate-400">Bill To</p>
            <p className="text-sm font-bold text-slate-900">{party?.partyName}</p>
            {company && <p className="font-semibold text-slate-700">{company.name}</p>}
            <p className="text-slate-600">Contact: {party?.contactPerson} ({party?.mobile})</p>
            {billAddr && (
              <p className="text-slate-600">
                {billAddr.fullAddress}, {billAddr.city}, {billAddr.state} - {billAddr.pinCode}
              </p>
            )}
            {party?.gstNumber && <p className="font-semibold text-slate-800">GSTIN: {party.gstNumber}</p>}
          </div>

          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase text-slate-400">Ship To</p>
            {shipAddr ? (
              <>
                <p className="font-bold text-slate-900">{shipAddr.addressName}</p>
                <p className="text-slate-600">{shipAddr.fullAddress}</p>
                <p className="text-slate-600">
                  {shipAddr.city}, {shipAddr.state} - {shipAddr.pinCode}
                </p>
                <p className="text-slate-600">Site Contact: {shipAddr.contactPerson} ({shipAddr.contactNumber})</p>
              </>
            ) : (
              <p className="text-slate-600">Same as Billing Address</p>
            )}
          </div>

          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice No:</span>
              <span className="font-mono font-bold text-slate-900">{invoice.invoiceNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice Date:</span>
              <span className="font-semibold">{formatDate(invoice.date)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Due Date:</span>
              <span className="font-semibold">{formatDate(invoice.dueDate)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Financial Year:</span>
              <span className="font-semibold">{invoice.financialYear}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Challan No:</span>
              <span className="font-semibold">{invoice.challanNumber || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Vehicle No:</span>
              <span className="font-semibold">{invoice.vehicleNumber || '-'}</span>
            </div>
          </div>
        </div>

        {/* Product Table */}
        <table className="w-full text-xs border-collapse my-5">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="px-3 py-2.5 text-left w-10">Sr.</th>
              <th className="px-3 py-2.5 text-left">Product Description</th>
              <th className="px-3 py-2.5 text-right">Qty</th>
              <th className="px-3 py-2.5 text-center">Unit</th>
              <th className="px-3 py-2.5 text-right">Rate</th>
              <th className="px-3 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 border border-slate-200">
            <tr>
              <td className="px-3 py-3">1</td>
              <td className="px-3 py-3">
                <p className="font-bold text-slate-900">{product?.name}</p>
                <p className="text-[11px] text-slate-500">Code: {product?.code} • {product?.description}</p>
              </td>
              <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatNumber(invoice.quantity)}</td>
              <td className="px-3 py-3 text-center">{invoice.unit}</td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatINR(invoice.rate, true)} <span className="text-[10px] text-slate-500">({invoice.rateUnit})</span>
              </td>
              <td className="px-3 py-3 text-right font-bold tabular-nums">{formatINR(invoice.subtotal, true)}</td>
            </tr>
          </tbody>
        </table>

        {/* Summary & Payment Info */}
        <div className="grid grid-cols-2 gap-6 text-xs">
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="font-bold text-slate-700 uppercase text-[10px]">Amount in Words</p>
              <p className="font-semibold text-slate-900 mt-0.5">{amountToWordsINR(invoice.finalAmount)}</p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="font-bold text-slate-700 uppercase text-[10px]">Payment Summary</p>
              <div className="flex justify-between">
                <span className="text-slate-500">Previous Outstanding (Info):</span>
                <span className="font-semibold">{formatINR(previousOutstanding, true)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current Invoice Amount:</span>
                <span className="font-semibold">{formatINR(invoice.finalAmount, true)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Received / Credited:</span>
                <span className="font-semibold text-emerald-700">{formatINR(fin.settledAmount, true)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200 font-bold">
                <span>Balance Due on Invoice:</span>
                <span className="text-rose-600">{formatINR(fin.pendingAmount, true)}</span>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 space-y-0.5">
              <p className="font-bold text-slate-700 uppercase text-[10px]">Bank Details</p>
              <p>Bank: <span className="font-semibold">{settings.bankName}</span> ({settings.branchName})</p>
              <p>A/C Name: <span className="font-semibold">{settings.accountName}</span></p>
              <p>A/C No: <span className="font-mono font-semibold">{settings.accountNumber}</span> | IFSC: <span className="font-mono font-semibold">{settings.ifscCode}</span></p>
            </div>
          </div>

          <div className="space-y-1.5 border border-slate-200 rounded-xl p-4 h-fit">
            <div className="flex justify-between">
              <span className="text-slate-600">Subtotal</span>
              <span className="font-semibold tabular-nums">{formatINR(invoice.subtotal, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Discount</span>
              <span className="font-semibold tabular-nums">- {formatINR(invoice.discount, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Loading Cost</span>
              <span className="font-semibold tabular-nums">+ {formatINR(invoice.additionalCharges, true)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-100">
              <span className="text-slate-700 font-semibold">Taxable Amount</span>
              <span className="font-bold tabular-nums">{formatINR(invoice.taxableAmount, true)}</span>
            </div>
            {invoice.gstMode === 'CGST_SGST' && invoice.taxPercent > 0 && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-600">CGST ({invoice.taxPercent / 2}%)</span>
                  <span className="tabular-nums">{formatINR(invoice.cgst, true)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">SGST ({invoice.taxPercent / 2}%)</span>
                  <span className="tabular-nums">{formatINR(invoice.sgst, true)}</span>
                </div>
              </>
            )}
            {invoice.gstMode === 'IGST' && invoice.taxPercent > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-600">IGST ({invoice.taxPercent}%)</span>
                <span className="tabular-nums">{formatINR(invoice.igst, true)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-600">Round Off</span>
              <span className="tabular-nums">{formatINR(invoice.roundOff, true)}</span>
            </div>
            <div className="flex justify-between pt-2.5 border-t-2 border-slate-900 text-base font-extrabold text-slate-900">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINR(invoice.finalAmount, true)}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-slate-200 grid grid-cols-3 gap-4 text-[11px] text-slate-600 items-end">
          <div className="col-span-2 space-y-1">
            <p><span className="font-bold text-slate-800">Payment Terms:</span> {settings.paymentTerms}</p>
            <p><span className="font-bold text-slate-800">Remarks:</span> {invoice.remarks || settings.invoiceNotes}</p>
            <p className="font-semibold text-blue-700 pt-1">Thank you for your business!</p>
          </div>
          <div className="text-right space-y-6">
            <div className="inline-block px-3 py-1 border border-dashed border-slate-400 rounded text-[10px] text-slate-500 uppercase">
              Business Stamp
            </div>
            <div>
              <p className="font-bold text-slate-900 border-t border-slate-400 pt-1">
                For {settings.businessName}
              </p>
              <p className="text-[10px]">Authorized Signatory</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
