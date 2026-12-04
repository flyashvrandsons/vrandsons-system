import React from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';

export interface SimpleDocumentRow {
  id: string;
  slipNo: string;
  date: string;
  gadiNumber: string;
  itemName: string;
  remark: string;
  qtyDisplay: string;
  rateDisplay: string;
  totalAmtDisplay: string;
}

export interface SimpleSummaryLine {
  label: string;
  value: string;
  bold?: boolean;
}

interface SimpleStatementDocumentProps {
  businessName: string;
  cityLine: string;
  phone: string;
  extraHeaderLine?: string;
  docNumberLabel: string;
  docNumber: string;
  docDate: string;
  partyLabel: string;
  partyName: string;
  subMetaLeft?: string;
  subMetaRight?: string;
  rows: SimpleDocumentRow[];
  totalQtyDisplay: string;
  totalAmtDisplay: string;
  extraChargesLines?: SimpleSummaryLine[];
  summaryLines: SimpleSummaryLine[];
  leftFooterNote?: React.ReactNode;
  emptyMessage?: string;
}

export function triggerPdfPrint(suggestedTitle: string): void {
  const prevTitle = document.title;
  document.title = suggestedTitle.replace(/[^a-zA-Z0-9_-]/g, '_');
  window.print();
  setTimeout(() => {
    document.title = prevTitle;
  }, 500);
}

export const PrintModalPortal: React.FC<{
  title: string;
  subtitle?: string;
  pdfTitle: string;
  onClose: () => void;
  toolbarExtra?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, pdfTitle, onClose, toolbarExtra, children }) => {
  return createPortal(
    <div className="print-modal-portal fixed inset-0 z-[95] bg-slate-900/60 overflow-y-auto p-4 print:p-0 print:bg-white print:static print:overflow-visible">
      <div className="max-w-4xl mx-auto bg-white rounded-2xl p-6 sm:p-8 shadow-2xl print-container border border-slate-200">
        {/* Non-Printable Preview Action Bar */}
        <div className="no-print space-y-3 pb-4 mb-5 border-b border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => triggerPdfPrint(pdfTitle)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Printer className="w-4 h-4" /> Print / Download PDF
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
              >
                <X className="w-4 h-4" /> Close
              </button>
            </div>
          </div>
          {toolbarExtra}
        </div>

        {children}
      </div>
    </div>,
    document.body
  );
};

export const SimpleStatementDocument: React.FC<SimpleStatementDocumentProps> = ({
  businessName,
  cityLine,
  phone,
  extraHeaderLine,
  docNumberLabel,
  docNumber,
  docDate,
  partyLabel,
  partyName,
  subMetaLeft,
  subMetaRight,
  rows,
  totalQtyDisplay,
  totalAmtDisplay,
  extraChargesLines,
  summaryLines,
  leftFooterNote,
  emptyMessage = 'No records found for this selection.',
}) => {
  return (
    <div className="text-slate-900 bg-white font-sans">
      {/* Header with Brand Logo on Top-Left & Centered Business Info */}
      <div className="flex items-center justify-between gap-4 pb-3 border-b-2 border-[#00254f]">
        <div className="shrink-0">
          <img
            src="/logo.png"
            alt={businessName}
            loading="eager"
            className="h-14 sm:h-16 w-auto object-contain"
          />
        </div>

        <div className="flex-1 text-center">
          <h1 className="text-xl font-extrabold tracking-wide uppercase text-[#00254f]">
            {businessName}
          </h1>
          {cityLine && (
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-700 mt-0.5">
              {cityLine}
            </p>
          )}
          {phone && (
            <p className="text-xs font-semibold text-slate-700 mt-0.5">
              {phone}
            </p>
          )}
          {extraHeaderLine && (
            <p className="text-[11px] font-medium text-slate-600 mt-0.5">{extraHeaderLine}</p>
          )}
        </div>

        {/* Right spacer balances the top-left logo so title stays optically centered */}
        <div className="hidden sm:block w-28 shrink-0" />
      </div>

      {/* Subtle Orange Accent Divider matching the logo */}
      <div className="h-[2px] w-full bg-[#fe7702] mb-2" />

      {/* Bordered Document Metadata Box */}
      <div className="border border-[#00254f] px-3 py-2 text-xs bg-white">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <p className="font-bold text-[#00254f]">
            {docNumberLabel} : <span className="font-bold text-slate-900">{docNumber}</span>
          </p>
          <p className="font-bold text-[#00254f]">
            Date : <span className="font-bold text-slate-900">{docDate}</span>
          </p>
        </div>
        <div className="flex flex-wrap justify-between items-center gap-2 mt-1">
          <p className="font-bold text-[#00254f]">
            {partyLabel} : <span className="uppercase text-slate-900">{partyName}</span>
          </p>
          {subMetaRight && <p className="font-semibold text-slate-800">{subMetaRight}</p>}
        </div>
        {subMetaLeft && (
          <p className="font-bold text-slate-900 mt-1">{subMetaLeft}</p>
        )}
      </div>

      {/* Main Bordered Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse border border-[#00254f] border-t-0">
          <thead>
            <tr className="bg-[#eff4fa] text-[#00254f] font-bold">
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-center w-9">No</th>
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-center">Slip No.</th>
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-center">Date</th>
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-center">Gadi Number</th>
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-center">Item Name</th>
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-center">Remark</th>
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-right">Qnty</th>
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-right">Rate</th>
              <th className="border border-[#00254f] border-t-0 px-2 py-1.5 text-right">Total Amt</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="border border-[#00254f] px-3 py-6 text-center text-slate-500">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => (
                <tr key={r.id}>
                  <td className="border border-[#00254f] px-2 py-1.5 text-center tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-[#00254f] px-2 py-1.5 text-center font-medium">
                    {r.slipNo}
                  </td>
                  <td className="border border-[#00254f] px-2 py-1.5 text-center tabular-nums whitespace-nowrap">
                    {r.date}
                  </td>
                  <td className="border border-[#00254f] px-2 py-1.5 text-center uppercase whitespace-nowrap">
                    {r.gadiNumber}
                  </td>
                  <td className="border border-[#00254f] px-2 py-1.5 text-center uppercase font-medium">
                    {r.itemName}
                  </td>
                  <td className="border border-[#00254f] px-2 py-1.5 text-left text-slate-700">
                    {r.remark}
                  </td>
                  <td className="border border-[#00254f] px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                    {r.qtyDisplay}
                  </td>
                  <td className="border border-[#00254f] px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                    {r.rateDisplay}
                  </td>
                  <td className="border border-[#00254f] px-2 py-1.5 text-right font-semibold tabular-nums whitespace-nowrap">
                    {r.totalAmtDisplay}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#eff4fa]/60 font-bold text-[#00254f]">
              <td colSpan={6} className="border border-[#00254f] px-2 py-1.5 text-left">
                Total :
              </td>
              <td className="border border-[#00254f] px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                {totalQtyDisplay}
              </td>
              <td className="border border-[#00254f] px-2 py-1.5 text-right" />
              <td className="border border-[#00254f] px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                {totalAmtDisplay}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Bottom Summary Section */}
      <div className="mt-3 flex flex-col sm:flex-row justify-between items-start gap-4 text-xs">
        <div className="flex-1 text-[11px] text-slate-700 space-y-1">
          {leftFooterNote}
        </div>

        <div className="w-full sm:w-auto sm:min-w-[260px] ml-auto space-y-1">
          {extraChargesLines && extraChargesLines.length > 0 && (
            <div className="pb-1 mb-1 border-b border-slate-300 space-y-1">
              {extraChargesLines.map((line) => (
                <div key={line.label} className="flex justify-between gap-6">
                  <span className="font-semibold text-slate-700">{line.label}</span>
                  <span className="font-semibold tabular-nums text-right">{line.value}</span>
                </div>
              ))}
            </div>
          )}

          {summaryLines.map((line) => (
            <div
              key={line.label}
              className={`flex justify-between gap-6 ${
                line.bold ? 'font-extrabold text-[#00254f] pt-1.5 border-t-2 border-[#fe7702] text-[13px]' : 'font-semibold text-slate-800'
              }`}
            >
              <span>{line.label}</span>
              <span className="tabular-nums text-right">{line.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
