import React from 'react';
import { useERP } from '../../context/ERPContext';
import { SalesInvoice } from '../../types/erp';
import { getPartyFinancialSummary, getSalesInvoiceFinancials } from '../../utils/calculations';
import { amountToWordsINR, formatBusinessAddressLine, formatDate, formatINR, formatNumber } from '../../utils/format';
import {
  PrintModalPortal,
  SimpleStatementDocument,
  SimpleSummaryLine,
} from './SimpleStatementDocument';

interface InvoicePrintModalProps {
  invoice: SalesInvoice | null;
  onClose: () => void;
}

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({ invoice, onClose }) => {
  const { state } = useERP();
  if (!invoice) return null;

  const { settings } = state;
  const party = state.parties.find((p) => p.id === invoice.partyId);
  const product = state.products.find((p) => p.id === invoice.productId);
  const shipAddr = state.partyAddresses.find((a) => a.id === invoice.deliveryAddressId);
  const fin = getSalesInvoiceFinancials(state, invoice);
  const partyFin = party ? getPartyFinancialSummary(state, party.id) : null;
  const previousOutstanding = Math.max(0, (partyFin?.outstandingReceivable ?? 0) - fin.pendingAmount);

  const isGst = settings.gstEnabled && invoice.gstMode !== 'NONE' && invoice.taxPercent > 0;

  const extraChargesLines: SimpleSummaryLine[] = [];
  if (invoice.discount > 0) {
    extraChargesLines.push({ label: 'Discount :', value: `- ${formatINR(invoice.discount, true)}` });
  }
  if (invoice.additionalCharges > 0) {
    extraChargesLines.push({ label: 'Loading / Charges :', value: `+ ${formatINR(invoice.additionalCharges, true)}` });
  }
  if (invoice.gstMode === 'CGST_SGST' && invoice.taxPercent > 0) {
    extraChargesLines.push({
      label: `CGST (${invoice.taxPercent / 2}%) :`,
      value: `+ ${formatINR(invoice.cgst, true)}`,
    });
    extraChargesLines.push({
      label: `SGST (${invoice.taxPercent / 2}%) :`,
      value: `+ ${formatINR(invoice.sgst, true)}`,
    });
  } else if (invoice.gstMode === 'IGST' && invoice.taxPercent > 0) {
    extraChargesLines.push({
      label: `IGST (${invoice.taxPercent}%) :`,
      value: `+ ${formatINR(invoice.igst, true)}`,
    });
  }
  if (Math.abs(invoice.roundOff) > 0.001) {
    extraChargesLines.push({
      label: 'Round Off :',
      value: formatINR(invoice.roundOff, true),
    });
  }
  if (extraChargesLines.length > 0) {
    extraChargesLines.push({
      label: 'Invoice Total :',
      value: formatINR(invoice.finalAmount, true),
      bold: true,
    });
  }

  const summaryLines: SimpleSummaryLine[] = [
    { label: 'Opening Balance :', value: formatINR(previousOutstanding, true) },
    { label: 'Total Paid Amount :', value: formatINR(fin.settledAmount, true) },
    { label: 'Total Pending Amount :', value: formatINR(fin.pendingAmount, true), bold: true },
  ];

  const locationLine = formatBusinessAddressLine(settings);

  return (
    <PrintModalPortal
      title={`Invoice Preview — ${invoice.invoiceNumber}`}
      subtitle="Simple A4 PDF format (no logo). Click Print / Download PDF to save."
      pdfTitle={`${invoice.invoiceNumber}_${party?.partyName || 'Invoice'}`}
      onClose={onClose}
    >
      <SimpleStatementDocument
        businessName={settings.businessName}
        cityLine={locationLine}
        phone={settings.phone}
        extraHeaderLine={isGst && settings.gstin ? `GSTIN: ${settings.gstin}` : undefined}
        docNumberLabel="Invoice No"
        docNumber={invoice.invoiceNumber}
        docDate={formatDate(invoice.date)}
        partyLabel="Customer Name"
        partyName={party?.partyName || '-'}
        subMetaLeft={
          shipAddr
            ? `Delivery Site : ${shipAddr.fullAddress}, ${shipAddr.city}${party?.gstNumber ? ` | GSTIN: ${party.gstNumber}` : ''}`
            : party?.gstNumber
            ? `GSTIN : ${party.gstNumber}`
            : undefined
        }
        subMetaRight={`Due Date : ${formatDate(invoice.dueDate)}`}
        rows={[
          {
            id: invoice.id,
            slipNo: invoice.challanNumber || '-',
            date: formatDate(invoice.date),
            gadiNumber: invoice.vehicleNumber || '-',
            itemName: product?.name || 'Bricks',
            remark: invoice.remarks || '',
            qtyDisplay: `${formatNumber(invoice.quantity)} ${invoice.unit}`,
            rateDisplay: formatNumber(invoice.rate, 2),
            totalAmtDisplay: formatINR(invoice.subtotal, true),
          },
        ]}
        totalQtyDisplay={`${formatNumber(invoice.quantity)} ${invoice.unit}`}
        totalAmtDisplay={formatINR(invoice.subtotal, true)}
        extraChargesLines={extraChargesLines}
        summaryLines={summaryLines}
        leftFooterNote={
          <div className="space-y-1">
            <p>
              <span className="font-bold">Amount in Words :</span> {amountToWordsINR(invoice.finalAmount)}
            </p>
            {settings.bankName && (
              <p>
                <span className="font-bold">Bank Details :</span> {settings.bankName} • A/C: {settings.accountNumber} • IFSC: {settings.ifscCode}
              </p>
            )}
          </div>
        }
      />
    </PrintModalPortal>
  );
};
