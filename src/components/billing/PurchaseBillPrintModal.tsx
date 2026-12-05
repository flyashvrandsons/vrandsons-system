import React from 'react';
import { useERP } from '../../context/ERPContext';
import { PurchaseBill } from '../../types/erp';
import { getPartyFinancialSummary, getPurchaseBillFinancials } from '../../utils/calculations';
import { amountToWordsINR, formatDate, formatINR, formatNumber } from '../../utils/format';
import {
  PrintModalPortal,
  SimpleStatementDocument,
  SimpleSummaryLine,
} from './SimpleStatementDocument';

interface PurchaseBillPrintModalProps {
  bill: PurchaseBill | null;
  onClose: () => void;
}

export const PurchaseBillPrintModal: React.FC<PurchaseBillPrintModalProps> = ({ bill, onClose }) => {
  const { state } = useERP();
  if (!bill) return null;

  const { settings } = state;
  const party = state.parties.find((p) => p.id === bill.partyId);
  const material =
    state.products.find((p) => p.id === bill.rawMaterialId) ||
    state.rawMaterials.find((m) => m.id === bill.rawMaterialId);
  const fin = getPurchaseBillFinancials(state, bill);
  const partyFin = party ? getPartyFinancialSummary(state, party.id) : null;
  const previousPayable = Math.max(0, (partyFin?.outstandingPayable ?? 0) - fin.pendingAmount);

  const isGst = bill.taxAmount > 0 && bill.taxPercent > 0;

  const extraChargesLines: SimpleSummaryLine[] = [];
  if (bill.discount > 0) {
    extraChargesLines.push({ label: 'Discount :', value: `- ${formatINR(bill.discount, true)}` });
  }
  if (bill.freightCharges > 0) {
    extraChargesLines.push({ label: 'Freight / Additional :', value: `+ ${formatINR(bill.freightCharges, true)}` });
  }
  if (isGst) {
    extraChargesLines.push({
      label: `GST (${bill.taxPercent}%) :`,
      value: `+ ${formatINR(bill.taxAmount, true)}`,
    });
  }
  if (extraChargesLines.length > 0) {
    extraChargesLines.push({
      label: 'Bill Total :',
      value: formatINR(bill.finalAmount, true),
      bold: true,
    });
  }

  const summaryLines: SimpleSummaryLine[] = [
    { label: 'Opening Balance :', value: formatINR(previousPayable, true) },
    { label: 'Total Paid Amount :', value: formatINR(fin.settledAmount, true) },
    { label: 'Total Pending Amount :', value: formatINR(fin.pendingAmount, true), bold: true },
  ];

  const locationLine = [settings.city, settings.state].filter(Boolean).join(', ');
  const qtyDecimals = bill.unit === 'TON' ? 2 : 0;

  return (
    <PrintModalPortal
      title={`Purchase Bill Preview — ${bill.purchaseNumber}`}
      subtitle="Simple A4 PDF format (no logo). Click Print / Download PDF to save."
      pdfTitle={`${bill.purchaseNumber}_${party?.partyName || 'PurchaseBill'}`}
      onClose={onClose}
    >
      <SimpleStatementDocument
        businessName={settings.businessName}
        cityLine={locationLine}
        phone={settings.phone}
        extraHeaderLine={isGst && settings.gstin ? `GSTIN: ${settings.gstin}` : undefined}
        docNumberLabel="Purchase Bill No"
        docNumber={bill.purchaseNumber}
        docDate={formatDate(bill.date)}
        partyLabel="Supplier Name"
        partyName={party?.partyName || '-'}
        subMetaLeft={party?.gstNumber ? `Supplier GSTIN : ${party.gstNumber}` : undefined}
        subMetaRight={`Due Date : ${formatDate(bill.dueDate)}`}
        rows={[
          {
            id: bill.id,
            slipNo: bill.challanNumber || '-',
            date: formatDate(bill.date),
            gadiNumber: bill.vehicleNumber || '-',
            itemName: material?.name || 'Raw Material',
            remark: bill.remarks || '',
            qtyDisplay: `${formatNumber(bill.quantity, qtyDecimals)} ${bill.unit}`,
            rateDisplay: formatNumber(bill.rate, 2),
            totalAmtDisplay: formatINR(bill.subtotal, true),
          },
        ]}
        totalQtyDisplay={`${formatNumber(bill.quantity, qtyDecimals)} ${bill.unit}`}
        totalAmtDisplay={formatINR(bill.subtotal, true)}
        extraChargesLines={extraChargesLines}
        summaryLines={summaryLines}
        leftFooterNote={
          <p>
            <span className="font-bold">Amount in Words :</span> {amountToWordsINR(bill.finalAmount)}
          </p>
        }
      />
    </PrintModalPortal>
  );
};
