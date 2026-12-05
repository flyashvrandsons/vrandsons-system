import React, { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Party } from '../../types/erp';
import { addDaysISO, formatDate, formatINR, formatNumber, getTodayISO } from '../../utils/format';
import {
  PrintModalPortal,
  SimpleDocumentRow,
  SimpleStatementDocument,
  SimpleSummaryLine,
} from './SimpleStatementDocument';

interface PartyStatementPrintModalProps {
  open: boolean;
  party: Party | null;
  onClose: () => void;
}

export const PartyStatementPrintModal: React.FC<PartyStatementPrintModalProps> = ({
  open,
  party,
  onClose,
}) => {
  const { state } = useERP();
  const today = getTodayISO();

  const hasSales = useMemo(
    () => (party ? state.salesInvoices.some((i) => i.partyId === party.id) : false),
    [party, state.salesInvoices]
  );
  const hasPurchases = useMemo(
    () => (party ? state.purchaseBills.some((b) => b.partyId === party.id) : false),
    [party, state.purchaseBills]
  );

  const defaultSide: 'Customer' | 'Supplier' =
    party?.type === 'Supplier'
      ? 'Supplier'
      : party?.type === 'Customer'
      ? 'Customer'
      : hasSales || !hasPurchases
      ? 'Customer'
      : 'Supplier';

  const [accountSide, setAccountSide] = useState<'Customer' | 'Supplier'>(defaultSide);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Keep side synced if party changes
  React.useEffect(() => {
    setAccountSide(defaultSide);
  }, [party?.id, defaultSide]);

  const statementData = useMemo(() => {
    if (!party) {
      return {
        rows: [] as SimpleDocumentRow[],
        totalQtyDisplay: '0',
        totalAmtDisplay: formatINR(0, true),
        summaryLines: [] as SimpleSummaryLine[],
        displayFrom: today,
        displayTo: today,
      };
    }

    const round2 = (n: number) => Math.round(n * 100) / 100;

    if (accountSide === 'Customer') {
      const allInvoices = state.salesInvoices
        .filter((i) => i.partyId === party.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      const allPayments = state.customerPayments.filter((p) => p.partyId === party.id);
      const allCreditNotes = state.adjustments.filter(
        (a) => a.partyId === party.id && a.type === 'Credit Note'
      );

      // Opening Balance before fromDate
      const priorInvoices = fromDate ? allInvoices.filter((i) => i.date < fromDate) : [];
      const priorPayments = fromDate ? allPayments.filter((p) => p.date < fromDate) : [];
      const priorCredits = fromDate ? allCreditNotes.filter((a) => a.date < fromDate) : [];

      const openingBalance = round2(
        priorInvoices.reduce((s, i) => s + i.finalAmount, 0) -
          priorPayments.reduce((s, p) => s + p.amount, 0) -
          priorCredits.reduce((s, a) => s + a.amount, 0)
      );

      // Period Invoices
      const periodInvoices = allInvoices.filter((i) => {
        if (fromDate && i.date < fromDate) return false;
        if (toDate && i.date > toDate) return false;
        return true;
      });
      const periodPayments = allPayments.filter((p) => {
        if (fromDate && p.date < fromDate) return false;
        if (toDate && p.date > toDate) return false;
        return true;
      });
      const periodCredits = allCreditNotes.filter((a) => {
        if (fromDate && a.date < fromDate) return false;
        if (toDate && a.date > toDate) return false;
        return true;
      });

      const periodSalesTotal = round2(periodInvoices.reduce((s, i) => s + i.finalAmount, 0));
      const totalPaidAmount = round2(
        periodPayments.reduce((s, p) => s + p.amount, 0) +
          periodCredits.reduce((s, a) => s + a.amount, 0)
      );
      const totalPendingAmount = round2(openingBalance + periodSalesTotal - totalPaidAmount);

      const unitsSet = new Set(periodInvoices.map((i) => i.unit));
      const singleUnit = unitsSet.size === 1 ? Array.from(unitsSet)[0] : '';
      const totalQty = periodInvoices.reduce((s, i) => s + i.quantity, 0);

      const rows: SimpleDocumentRow[] = periodInvoices.map((inv) => {
        const prod = state.products.find((p) => p.id === inv.productId);
        return {
          id: inv.id,
          slipNo: inv.challanNumber || inv.invoiceNumber,
          date: formatDate(inv.date),
          gadiNumber: inv.vehicleNumber || '-',
          itemName: prod?.name || 'Bricks',
          remark: inv.remarks || '',
          qtyDisplay: singleUnit
            ? formatNumber(inv.quantity)
            : `${formatNumber(inv.quantity)} ${inv.unit}`,
          rateDisplay: formatNumber(inv.rate, 2),
          totalAmtDisplay: formatINR(inv.finalAmount, true),
        };
      });

      const earliestDate = allInvoices[0]?.date || allPayments[0]?.date || today;
      const latestDate =
        periodInvoices[periodInvoices.length - 1]?.date || toDate || today;

      return {
        rows,
        totalQtyDisplay:
          periodInvoices.length === 0
            ? '0'
            : singleUnit
            ? `${formatNumber(totalQty)} ${singleUnit}`
            : formatNumber(totalQty),
        totalAmtDisplay: formatINR(periodSalesTotal, true),
        summaryLines: [
          { label: 'Opening Balance :', value: formatINR(openingBalance, true) },
          { label: 'Total Paid Amount :', value: formatINR(totalPaidAmount, true) },
          { label: 'Total Pending Amount :', value: formatINR(totalPendingAmount, true), bold: true },
        ],
        displayFrom: fromDate || earliestDate,
        displayTo: toDate || latestDate || today,
      };
    } else {
      // Supplier Statement
      const allBills = state.purchaseBills
        .filter((b) => b.partyId === party.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      const allPayments = state.supplierPayments.filter((p) => p.partyId === party.id);
      const allDebitNotes = state.adjustments.filter(
        (a) => a.partyId === party.id && a.type === 'Debit Note'
      );

      const priorBills = fromDate ? allBills.filter((b) => b.date < fromDate) : [];
      const priorPayments = fromDate ? allPayments.filter((p) => p.date < fromDate) : [];
      const priorDebits = fromDate ? allDebitNotes.filter((a) => a.date < fromDate) : [];

      const openingBalance = round2(
        priorBills.reduce((s, b) => s + b.finalAmount, 0) -
          priorPayments.reduce((s, p) => s + p.amount, 0) -
          priorDebits.reduce((s, a) => s + a.amount, 0)
      );

      const periodBills = allBills.filter((b) => {
        if (fromDate && b.date < fromDate) return false;
        if (toDate && b.date > toDate) return false;
        return true;
      });
      const periodPayments = allPayments.filter((p) => {
        if (fromDate && p.date < fromDate) return false;
        if (toDate && p.date > toDate) return false;
        return true;
      });
      const periodDebits = allDebitNotes.filter((a) => {
        if (fromDate && a.date < fromDate) return false;
        if (toDate && a.date > toDate) return false;
        return true;
      });

      const periodPurchasesTotal = round2(periodBills.reduce((s, b) => s + b.finalAmount, 0));
      const totalPaidAmount = round2(
        periodPayments.reduce((s, p) => s + p.amount, 0) +
          periodDebits.reduce((s, a) => s + a.amount, 0)
      );
      const totalPendingAmount = round2(openingBalance + periodPurchasesTotal - totalPaidAmount);

      const unitsSet = new Set(periodBills.map((b) => b.unit));
      const singleUnit = unitsSet.size === 1 ? Array.from(unitsSet)[0] : '';
      const totalQty = periodBills.reduce((s, b) => s + b.quantity, 0);

      const rows: SimpleDocumentRow[] = periodBills.map((bill) => {
        const mat =
          state.products.find((p) => p.id === bill.rawMaterialId) ||
          state.rawMaterials.find((m) => m.id === bill.rawMaterialId);
        const qtyDec = bill.unit === 'TON' ? 2 : 0;
        return {
          id: bill.id,
          slipNo: bill.challanNumber || bill.purchaseNumber,
          date: formatDate(bill.date),
          gadiNumber: bill.vehicleNumber || '-',
          itemName: mat?.name || 'Raw Material',
          remark: bill.remarks || '',
          qtyDisplay: singleUnit
            ? formatNumber(bill.quantity, qtyDec)
            : `${formatNumber(bill.quantity, qtyDec)} ${bill.unit}`,
          rateDisplay: formatNumber(bill.rate, 2),
          totalAmtDisplay: formatINR(bill.finalAmount, true),
        };
      });

      const earliestDate = allBills[0]?.date || allPayments[0]?.date || today;
      const latestDate = periodBills[periodBills.length - 1]?.date || toDate || today;

      return {
        rows,
        totalQtyDisplay:
          periodBills.length === 0
            ? '0'
            : singleUnit
            ? `${formatNumber(totalQty, singleUnit === 'TON' ? 2 : 0)} ${singleUnit}`
            : formatNumber(totalQty, 2),
        totalAmtDisplay: formatINR(periodPurchasesTotal, true),
        summaryLines: [
          { label: 'Opening Balance :', value: formatINR(openingBalance, true) },
          { label: 'Total Paid Amount :', value: formatINR(totalPaidAmount, true) },
          { label: 'Total Pending Amount :', value: formatINR(totalPendingAmount, true), bold: true },
        ],
        displayFrom: fromDate || earliestDate,
        displayTo: toDate || latestDate || today,
      };
    }
  }, [party, accountSide, fromDate, toDate, state, today]);

  if (!open || !party) return null;

  const { settings } = state;
  const locationLine = [settings.city, settings.state].filter(Boolean).join(', ');
  const stmtNumber = `STMT-${party.partyCode}`;

  const setPreset = (preset: 'all' | 'this_month' | 'last_3_months') => {
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === 'this_month') {
      setFromDate(`${today.slice(0, 7)}-01`);
      setToDate(today);
    } else {
      setFromDate(addDaysISO(today, -90));
      setToDate(today);
    }
  };

  return (
    <PrintModalPortal
      title={`Statement Preview — ${party.partyName}`}
      subtitle="Simple statement format (no logo). Choose a date range below before downloading PDF."
      pdfTitle={`Statement_${party.partyName}_${today}`}
      onClose={onClose}
      toolbarExtra={
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-600 flex items-center gap-1">
              <CalendarDays className="w-3.5 h-3.5 text-blue-600" /> Date Range:
            </span>
            <button
              type="button"
              onClick={() => setPreset('all')}
              className={`px-2.5 py-1 rounded-lg font-semibold ${
                !fromDate && !toDate ? 'bg-white text-blue-700 shadow-xs border border-slate-200' : 'text-slate-600 hover:bg-slate-200/50'
              }`}
            >
              All Dates
            </button>
            <button
              type="button"
              onClick={() => setPreset('this_month')}
              className="px-2.5 py-1 rounded-lg font-semibold text-slate-600 hover:bg-slate-200/50"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => setPreset('last_3_months')}
              className="px-2.5 py-1 rounded-lg font-semibold text-slate-600 hover:bg-slate-200/50"
            >
              Last 3 Months
            </button>
            <div className="flex items-center gap-1.5 ml-1">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-xs"
                title="From Date"
              />
              <span className="text-slate-400 font-semibold">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-xs"
                title="To Date"
              />
            </div>
          </div>

          {party.type === 'Both' && (
            <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setAccountSide('Customer')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                  accountSide === 'Customer' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Customer (Sales)
              </button>
              <button
                type="button"
                onClick={() => setAccountSide('Supplier')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                  accountSide === 'Supplier' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Supplier (Purchases)
              </button>
            </div>
          )}
        </div>
      }
    >
      <SimpleStatementDocument
        businessName={settings.businessName}
        cityLine={locationLine}
        phone={settings.phone}
        docNumberLabel="Statement No"
        docNumber={stmtNumber}
        docDate={formatDate(today)}
        partyLabel={accountSide === 'Customer' ? 'Customer Name' : 'Supplier Name'}
        partyName={party.partyName}
        subMetaLeft={`Date : ${formatDate(statementData.displayFrom)} To ${formatDate(statementData.displayTo)}`}
        rows={statementData.rows}
        totalQtyDisplay={statementData.totalQtyDisplay}
        totalAmtDisplay={statementData.totalAmtDisplay}
        summaryLines={statementData.summaryLines}
      />
    </PrintModalPortal>
  );
};
