import React from 'react';
import { GeneratedBill } from '../../types/erp';
import { amountToWordsINR, formatDate } from '../../utils/format';
import { PrintModalPortal } from './SimpleStatementDocument';

interface GeneratedBillPrintModalProps {
  bill: GeneratedBill | null;
  onClose: () => void;
}

export const GeneratedBillPrintModal: React.FC<GeneratedBillPrintModalProps> = ({ bill, onClose }) => {
  if (!bill) return null;

  const partyDisplay = (bill.billName || bill.buyerName || '-').toUpperCase();
  const addressDisplay = (bill.address || '-').toUpperCase();
  const gstDisplay = (bill.gstNumber || '-').toUpperCase();
  const roundOffValue = Number(bill.roundOff || 0);
  const wordsRaw = amountToWordsINR(bill.grandTotal);
  const wordsClean = wordsRaw.replace(/\s+Rupees Only$/i, ' Only');
  const hasCustomBank = Boolean(bill.bankBranch?.trim());

  return (
    <PrintModalPortal
      title={`${bill.billType} Preview — Bill #${bill.billNumber || '-'}`}
      subtitle="Full A4 Bill Format ready to Print or Save as PDF."
      pdfTitle={`${bill.billType.replace(/\s+/g, '_')}_Bill_${bill.billNumber || 'Draft'}_${
        bill.billName || bill.buyerName || 'Customer'
      }`}
      onClose={onClose}
    >
      <div
        className="w-full max-w-[190mm] print:max-w-none print:w-full min-h-[272mm] print:h-[273mm] print:min-h-[273mm] mx-auto bg-white text-black border-[1.5px] border-black box-border flex flex-col"
        style={{ fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif" }}
      >
        {/* Top Bill Type Row */}
        <div className="border-b border-black py-1.5 text-center text-[13px] font-bold tracking-wider uppercase shrink-0">
          {bill.billType}
        </div>

        {/* Company Header (K R P BRICKS exact details) */}
        <div className="border-b border-black px-4 pt-2 pb-3.5 text-center shrink-0">
          <div className="text-right text-[11.5px] font-bold text-black leading-none mb-1">
            9825474047
          </div>
          <h1
            className="text-[26px] font-extrabold tracking-wide uppercase leading-tight"
            style={{ color: '#e11d1d' }}
          >
            K R P BRICKS
          </h1>
          <p className="text-[11px] font-bold text-black uppercase mt-1.5 tracking-tight">
            BLOCK NO.235,AT.PO. AMBA,KIM MANDAVI ROAD TA. MANDAVI, DIST. SURAT
          </p>
          <p
            className="text-[11px] font-bold uppercase mt-1.5"
            style={{ color: '#1e3a8a' }}
          >
            GST NO. 24AXHPP6307P1ZZ
          </p>
        </div>

        {/* Party & Bill Number/Date Block */}
        <div className="grid grid-cols-12 border-b-[1.5px] border-black text-[11.5px] shrink-0">
          <div className="col-span-8 px-3 py-3 space-y-2">
            <div className="flex items-start gap-2">
              <span className="font-bold w-24 shrink-0">PARTY NAME :</span>
              <span className="font-bold uppercase">{partyDisplay}</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="font-bold w-24 shrink-0">ADDRESS :</span>
              <span className="uppercase leading-snug">{addressDisplay}</span>
            </div>
            {bill.deliveryAddress && (
              <div className="flex items-start gap-2">
                <span className="font-bold w-24 shrink-0">D.ADD :</span>
                <span className="uppercase leading-snug">{bill.deliveryAddress}</span>
              </div>
            )}
            <div className="flex items-start gap-2 pt-0.5">
              <span className="font-bold w-24 shrink-0">GST NO :</span>
              <span className="uppercase">{gstDisplay}</span>
            </div>
          </div>

          <div className="col-span-4 border-l border-black px-3 py-3 flex flex-col justify-between">
            <div className="flex items-center gap-3 pt-1">
              <span className="font-bold w-20 shrink-0">BILL NO.</span>
              <span className="font-semibold">{bill.billNumber || '-'}</span>
            </div>
            <div className="flex items-center gap-3 pb-0.5">
              <span className="font-bold w-20 shrink-0">DATE :</span>
              <span className="font-semibold">{formatDate(bill.date)}</span>
            </div>
          </div>
        </div>

        {/* Items Table Area (Flex-1 fills entire remaining A4 vertical space seamlessly) */}
        <div className="flex-1 flex flex-col min-h-[70mm]">
          <table className="w-full border-collapse text-[11.5px] table-fixed">
            <colgroup>
              <col className="w-[46%]" />
              <col className="w-[11%]" />
              <col className="w-[14%]" />
              <col className="w-[12%]" />
              <col className="w-[17%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-black">
                <th className="border-r border-black py-2 px-2.5 text-center font-bold">
                  DESCRIPTION OF GOODS
                </th>
                <th className="border-r border-black py-2 px-2 text-center font-bold">
                  HSN/S
                </th>
                <th className="border-r border-black py-2 px-2 text-center font-bold">
                  QNTY
                </th>
                <th className="border-r border-black py-2 px-2 text-center font-bold">
                  RATE
                </th>
                <th className="py-2 px-2.5 text-center font-bold">AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {bill.items.map((item, idx) => (
                <tr key={item.id || idx}>
                  <td className="border-r border-black py-2 px-2.5 align-top uppercase font-medium">
                    {item.productName}
                  </td>
                  <td className="border-r border-black py-2 px-2 text-center align-top tabular-nums">
                    {item.hsnCode || '6901'}
                  </td>
                  <td className="border-r border-black py-2 px-2 text-right align-top tabular-nums">
                    {Number(item.quantity || 0).toFixed(3)}
                  </td>
                  <td className="border-r border-black py-2 px-2 text-right align-top tabular-nums">
                    {Number(item.rate || 0).toFixed(2)}
                  </td>
                  <td className="py-2 px-2.5 text-right align-top tabular-nums font-medium">
                    {Number(item.total || 0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Continuous full-height vertical column borders stretching to Bank Details */}
          <div className="flex-1 flex min-h-[20mm]">
            <div className="w-[46%] border-r border-black" />
            <div className="w-[11%] border-r border-black" />
            <div className="w-[14%] border-r border-black" />
            <div className="w-[12%] border-r border-black" />
            <div className="w-[17%]" />
          </div>
        </div>

        {/* Bank Details + GST / Totals Block */}
        <div className="border-t border-black grid grid-cols-12 shrink-0">
          {/* Left Side: Bank Details & Words */}
          <div className="col-span-7 flex flex-col justify-between">
            <div className="border-b border-black px-2.5 py-1.5 text-[11.5px] font-bold">
              BANK DETAILS :
            </div>
            <div className="px-2.5 py-2.5 text-[11.5px] font-bold uppercase space-y-1.5 flex-1">
              <p>K R P BRICKS</p>
              {hasCustomBank ? (
                <p>{bill.bankBranch}</p>
              ) : (
                <>
                  <p>HDFC BANK</p>
                  <p>IFSC CODE: HDFC0003315</p>
                  <p>AC. NO.: 50200065919600</p>
                </>
              )}
              {(bill.chequeNo || bill.chequeDate) && (
                <p className="text-[10.5px] font-semibold pt-1">
                  {bill.chequeNo ? `CHEQUE NO: ${bill.chequeNo}` : ''}
                  {bill.chequeNo && bill.chequeDate ? ' | ' : ''}
                  {bill.chequeDate ? `CHQ. DATE: ${formatDate(bill.chequeDate)}` : ''}
                </p>
              )}
            </div>
            <div className="border-t border-black px-2.5 py-2 text-[11px] leading-snug">
              <span className="font-bold">Rupees In Word : </span>
              <span>{wordsClean}</span>
            </div>
          </div>

          {/* Right Side: Totals & Taxes */}
          <div className="col-span-5 border-l border-black text-[11.5px] flex flex-col justify-between">
            <div className="border-b border-black flex items-center justify-between px-2.5 py-1.5">
              <span className="font-bold">Total :</span>
              <span className="font-bold tabular-nums">{Number(bill.subtotal || 0).toFixed(2)}</span>
            </div>
            <div className="border-b border-black flex items-center justify-between px-2.5 py-1.5">
              <span>CGST({Number(bill.cgstPercent || 0)}%) :</span>
              <span className="tabular-nums">{Number(bill.cgstAmount || 0).toFixed(2)}</span>
            </div>
            <div className="border-b border-black flex items-center justify-between px-2.5 py-1.5">
              <span>SGST({Number(bill.sgstPercent || 0)}%) :</span>
              <span className="tabular-nums">{Number(bill.sgstAmount || 0).toFixed(2)}</span>
            </div>
            <div className="border-b border-black flex items-center justify-between px-2.5 py-1.5">
              <span>IGST({Number(bill.igstPercent || 0)}%) :</span>
              <span className="tabular-nums">{Number(bill.igstAmount || 0).toFixed(2)}</span>
            </div>
            <div className="border-b border-black flex items-center justify-between px-2.5 py-1.5">
              <span>Round Off</span>
              <span className="tabular-nums">{roundOffValue.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between px-2.5 py-2 text-[12.5px] font-bold">
              <span>Grand Total :</span>
              <span className="tabular-nums">{Number(bill.grandTotal || 0).toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Bottom Declaration & Signatory Block */}
        <div className="border-t border-black grid grid-cols-12 shrink-0">
          <div className="col-span-7 p-3 flex flex-col justify-between min-h-[38mm] text-[11px]">
            <div>
              <p className="font-bold mb-1">DECLARATION</p>
              <p className="leading-snug">
                We declare that this invoice shows the actual price of goods described and that
                all particulers are true and correct .
              </p>
              <p className="font-bold uppercase mt-2.5">SUBJECT TO SURAT JURISDICTION</p>
            </div>
            <p className="font-bold pt-6">Customer&apos;s Seal and Signture</p>
          </div>

          <div className="col-span-5 border-l border-black p-3 flex flex-col justify-between min-h-[38mm] text-[11.5px]">
            <p className="font-bold text-right">For , K R P BRICKS</p>
            <img
              src="/krp-signature.png"
              alt="Authorized Signature"
              className="h-16 w-auto object-contain mx-auto my-2"
            />
            <p className="font-bold text-center">( Authorized Signatory )</p>
          </div>
        </div>
      </div>
    </PrintModalPortal>
  );
};
