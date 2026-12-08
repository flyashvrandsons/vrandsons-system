import React, { useMemo, useState } from 'react';
import { BarChart3, Download, Printer, AlertCircle } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  getAllVehicleTrips,
  getPartyFinancialSummary,
  getProductStock,
  getPurchaseBillFinancials,
  getRawMaterialStock,
  getSalesInvoiceFinancials,
  round2,
} from '../../utils/calculations';
import { exportToCSV, formatDate, formatINR, formatNumber, formatWeight, getTodayISO } from '../../utils/format';

type ReportKey =
  | 'rm_inward'
  | 'rm_consumption'
  | 'production'
  | 'outward'
  | 'inventory'
  | 'purchase'
  | 'sales'
  | 'customer_sales'
  | 'supplier_purchase'
  | 'customer_outstanding'
  | 'supplier_outstanding'
  | 'net_balances'
  | 'payments_received'
  | 'payments_made'
  | 'vehicle_trips'
  | 'vehicle_expenses'
  | 'production_efficiency'
  | 'pnl';

const REPORT_LIST: { key: ReportKey; label: string }[] = [
  { key: 'rm_inward', label: '1. Raw Material Inward' },
  { key: 'rm_consumption', label: '2. Raw Material Consumption' },
  { key: 'production', label: '3. Production' },
  { key: 'outward', label: '4. Finished Product Outward' },
  { key: 'inventory', label: '5. Current Inventory' },
  { key: 'purchase', label: '6. Purchase' },
  { key: 'sales', label: '7. Sales' },
  { key: 'customer_sales', label: '8. Customer-wise Sales' },
  { key: 'supplier_purchase', label: '9. Supplier-wise Purchase' },
  { key: 'customer_outstanding', label: '10. Customer Outstanding' },
  { key: 'supplier_outstanding', label: '11. Supplier Outstanding' },
  { key: 'net_balances', label: '12. Net Party Balances' },
  { key: 'payments_received', label: '13. Payments Received' },
  { key: 'payments_made', label: '14. Payments Made' },
  { key: 'vehicle_trips', label: '15. Vehicle Trips' },
  { key: 'vehicle_expenses', label: '16. Vehicle Expenses' },
  { key: 'production_efficiency', label: '17. Production Efficiency' },
  { key: 'pnl', label: '18. Profit & Loss Overview' },
];

type PeriodMode = 'All' | 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Yearly' | 'FY' | 'Custom';

export const ReportsPage: React.FC = () => {
  const { state } = useERP();
  const [selectedReport, setSelectedReport] = useState<ReportKey>('pnl');
  const [period, setPeriod] = useState<PeriodMode>('FY');
  const [fy, setFy] = useState(state.settings.financialYear);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const inRange = (isoDate: string): boolean => {
    if (!isoDate) return false;
    const today = getTodayISO();
    const d = new Date(isoDate);
    const now = new Date(today);
    if (period === 'All') return true;
    if (period === 'Daily') return isoDate === today;
    if (period === 'Weekly') {
      const diff = (now.getTime() - d.getTime()) / (1000 * 86400);
      return diff >= 0 && diff <= 7;
    }
    if (period === 'Monthly') {
      return isoDate.slice(0, 7) === today.slice(0, 7);
    }
    if (period === 'Quarterly') {
      const diff = (now.getTime() - d.getTime()) / (1000 * 86400);
      return diff >= 0 && diff <= 90;
    }
    if (period === 'Yearly') {
      return isoDate.slice(0, 4) === today.slice(0, 4);
    }
    if (period === 'FY') {
      if (fy === 'FY 2026-27') return isoDate >= '2026-04-01' && isoDate <= '2027-03-31';
      if (fy === 'FY 2025-26') return isoDate >= '2025-04-01' && isoDate <= '2026-03-31';
      return true;
    }
    if (period === 'Custom') {
      if (customFrom && isoDate < customFrom) return false;
      if (customTo && isoDate > customTo) return false;
      return true;
    }
    return true;
  };

  // Financial Summary derived strictly from filtered period
  const finSummary = useMemo(() => {
    const sales = round2(state.salesInvoices.filter((i) => inRange(i.date)).reduce((s, i) => s + i.finalAmount, 0));
    const purchases = round2(state.purchaseBills.filter((b) => inRange(b.date)).reduce((s, b) => s + b.finalAmount, 0));
    const cashReceived = round2(state.customerPayments.filter((p) => inRange(p.date)).reduce((s, p) => s + p.amount, 0));
    const cashPaid = round2(state.supplierPayments.filter((p) => inRange(p.date)).reduce((s, p) => s + p.amount, 0));
    const vehicleOpEx = round2(state.vehicleExpenses.filter((e) => inRange(e.date)).reduce((s, e) => s + e.amount, 0));
    const creditNotes = round2(
      state.adjustments.filter((a) => a.type === 'Credit Note' && inRange(a.date)).reduce((s, a) => s + a.amount, 0)
    );
    const debitNotes = round2(
      state.adjustments.filter((a) => a.type === 'Debit Note' && inRange(a.date)).reduce((s, a) => s + a.amount, 0)
    );

    const totalReceivables = round2(
      state.salesInvoices.reduce((s, inv) => s + getSalesInvoiceFinancials(state, inv).pendingAmount, 0)
    );
    const totalPayables = round2(
      state.purchaseBills.reduce((s, bill) => s + getPurchaseBillFinancials(state, bill).pendingAmount, 0)
    );
    const netPartyBalance = round2(totalReceivables - totalPayables);
    const netRevenue = round2(sales - creditNotes);
    const netPurchaseCost = round2(purchases - debitNotes);
    const partialOperatingMargin = round2(netRevenue - netPurchaseCost - vehicleOpEx);

    return {
      sales,
      purchases,
      cashReceived,
      cashPaid,
      vehicleOpEx,
      creditNotes,
      debitNotes,
      totalReceivables: round2(totalReceivables),
      totalPayables: round2(totalPayables),
      netPartyBalance,
      netRevenue,
      netPurchaseCost,
      partialOperatingMargin,
    };
  }, [state, period, fy, customFrom, customTo]);

  // Build tabular dataset for the active report
  const reportData = useMemo((): { headers: string[]; rows: (string | number)[][] } => {
    switch (selectedReport) {
      case 'rm_inward':
        return {
          headers: ['Inward No', 'Date', 'Supplier', 'Material', 'Qty', 'Unit', 'Weight (KG)', 'Final Amount'],
          rows: state.inwardTransactions
            .filter((t) => inRange(t.date))
            .map((t) => [
              t.inwardNumber,
              formatDate(t.date),
              state.parties.find((p) => p.id === t.partyId)?.partyName || '',
              state.rawMaterials.find((m) => m.id === t.rawMaterialId)?.name || '',
              t.quantity,
              t.unit,
              t.normalizedKg,
              formatINR(t.finalAmount),
            ]),
        };

      case 'rm_consumption':
        return {
          headers: ['Prod No', 'Date', 'Batch', 'Raw Material', 'Consumed Qty', 'Unit', 'Consumed (KG)'],
          rows: state.productionTransactions
            .filter((p) => inRange(p.date))
            .map((p) => [
              p.productionNumber,
              formatDate(p.date),
              p.batchNumber,
              state.rawMaterials.find((m) => m.id === p.rawMaterialId)?.name || '',
              p.rawMaterialConsumed,
              p.consumptionUnit,
              p.normalizedConsumedKg,
            ]),
        };

      case 'production':
        return {
          headers: ['Prod No', 'Date', 'Batch', 'Product', 'Manufactured', 'Damaged', 'Net Good Bricks'],
          rows: state.productionTransactions
            .filter((p) => inRange(p.date))
            .map((p) => [
              p.productionNumber,
              formatDate(p.date),
              p.batchNumber,
              state.products.find((pr) => pr.id === p.productId)?.name || '',
              p.totalManufactured,
              p.damagedRejected,
              p.netGoodBricks,
            ]),
        };

      case 'outward':
        return {
          headers: ['Outward No', 'Invoice No', 'Date', 'Customer', 'Product', 'Qty', 'Vehicle', 'Amount'],
          rows: state.outwardTransactions
            .filter((o) => inRange(o.date))
            .map((o) => [
              o.outwardNumber,
              state.salesInvoices.find((i) => i.outwardTransactionId === o.id)?.invoiceNumber || '',
              formatDate(o.date),
              state.parties.find((p) => p.id === o.partyId)?.partyName || '',
              state.products.find((pr) => pr.id === o.productId)?.name || '',
              o.quantity,
              o.vehicleNumber,
              formatINR(o.finalAmount),
            ]),
        };

      case 'inventory': {
        const rmRows = state.rawMaterials.map((m) => {
          const s = getRawMaterialStock(state, m.id)!;
          return ['Raw Material', m.code, m.name, formatWeight(s.openingStockKg), formatWeight(s.availableStockKg), s.status];
        });
        const prRows = state.products.map((p) => {
          const s = getProductStock(state, p.id)!;
          return ['Finished Product', p.code, p.name, `${formatNumber(s.openingStock)} PCS`, `${formatNumber(s.availableStock)} PCS`, s.status];
        });
        return {
          headers: ['Category', 'Code', 'Item Name', 'Opening Stock', 'Available Stock', 'Status'],
          rows: [...rmRows, ...prRows],
        };
      }

      case 'purchase':
        return {
          headers: ['Bill No', 'Date', 'Supplier', 'Material', 'Total', 'Paid', 'Pending', 'Status'],
          rows: state.purchaseBills
            .filter((b) => inRange(b.date))
            .map((b) => {
              const fin = getPurchaseBillFinancials(state, b);
              return [
                b.purchaseNumber,
                formatDate(b.date),
                state.parties.find((p) => p.id === b.partyId)?.partyName || '',
                state.rawMaterials.find((m) => m.id === b.rawMaterialId)?.name || '',
                formatINR(b.finalAmount),
                formatINR(fin.settledAmount),
                formatINR(fin.pendingAmount),
                fin.status,
              ];
            }),
        };

      case 'sales':
        return {
          headers: ['Invoice No', 'Date', 'Customer', 'Product', 'Qty', 'Total', 'Received', 'Pending', 'Status'],
          rows: state.salesInvoices
            .filter((i) => inRange(i.date))
            .map((i) => {
              const fin = getSalesInvoiceFinancials(state, i);
              return [
                i.invoiceNumber,
                formatDate(i.date),
                state.parties.find((p) => p.id === i.partyId)?.partyName || '',
                state.products.find((pr) => pr.id === i.productId)?.name || '',
                i.quantity,
                formatINR(i.finalAmount),
                formatINR(fin.settledAmount),
                formatINR(fin.pendingAmount),
                fin.status,
              ];
            }),
        };

      case 'customer_sales':
        return {
          headers: ['Customer', 'Invoices Count', 'Total Sales (Billed)', 'Cash Received', 'Credit Notes', 'Outstanding Receivable'],
          rows: state.parties
            .filter((p) => p.type !== 'Supplier')
            .map((p) => {
              const invs = state.salesInvoices.filter((i) => i.partyId === p.id && inRange(i.date));
              const sum = getPartyFinancialSummary(state, p.id)!;
              return [
                p.partyName,
                invs.length,
                formatINR(invs.reduce((s, i) => s + i.finalAmount, 0)),
                formatINR(sum.totalPaymentsReceived),
                formatINR(sum.totalCreditNotes),
                formatINR(sum.outstandingReceivable),
              ];
            }),
        };

      case 'supplier_purchase':
        return {
          headers: ['Supplier', 'Bills Count', 'Total Purchase', 'Cash Paid', 'Debit Notes', 'Outstanding Payable'],
          rows: state.parties
            .filter((p) => p.type !== 'Customer')
            .map((p) => {
              const bills = state.purchaseBills.filter((b) => b.partyId === p.id && inRange(b.date));
              const sum = getPartyFinancialSummary(state, p.id)!;
              return [
                p.partyName,
                bills.length,
                formatINR(bills.reduce((s, b) => s + b.finalAmount, 0)),
                formatINR(sum.totalPaymentsMade),
                formatINR(sum.totalDebitNotes),
                formatINR(sum.outstandingPayable),
              ];
            }),
        };

      case 'customer_outstanding':
        return {
          headers: ['Customer', 'Total Billed', 'Received + CN', 'Outstanding Receivable'],
          rows: state.parties
            .map((p) => getPartyFinancialSummary(state, p.id)!)
            .filter((s) => s.outstandingReceivable > 0)
            .map((s) => [
              s.party.partyName,
              formatINR(s.totalSales),
              formatINR(s.totalPaymentsReceived + s.totalCreditNotes),
              formatINR(s.outstandingReceivable),
            ]),
        };

      case 'supplier_outstanding':
        return {
          headers: ['Supplier', 'Total Billed', 'Paid + DN', 'Outstanding Payable'],
          rows: state.parties
            .map((p) => getPartyFinancialSummary(state, p.id)!)
            .filter((s) => s.outstandingPayable > 0)
            .map((s) => [
              s.party.partyName,
              formatINR(s.totalPurchases),
              formatINR(s.totalPaymentsMade + s.totalDebitNotes),
              formatINR(s.outstandingPayable),
            ]),
        };

      case 'net_balances':
        return {
          headers: ['Party', 'Type', 'Receivable', 'Payable', 'Net Balance', 'Direction'],
          rows: state.parties.map((p) => {
            const s = getPartyFinancialSummary(state, p.id)!;
            return [
              p.partyName,
              p.type,
              formatINR(s.outstandingReceivable),
              formatINR(s.outstandingPayable),
              formatINR(s.netBalance),
              s.balanceDirection,
            ];
          }),
        };

      case 'payments_received':
        return {
          headers: ['Receipt No', 'Date', 'Customer', 'Mode', 'Reference', 'Advance?', 'Amount'],
          rows: state.customerPayments
            .filter((p) => inRange(p.date))
            .map((p) => [
              p.receiptNumber,
              formatDate(p.date),
              state.parties.find((pt) => pt.id === p.partyId)?.partyName || '',
              p.paymentMode,
              p.referenceNumber || '-',
              p.isAdvance ? 'Yes' : 'No',
              formatINR(p.amount),
            ]),
        };

      case 'payments_made':
        return {
          headers: ['Payment No', 'Date', 'Supplier', 'Mode', 'Reference', 'Advance?', 'Amount'],
          rows: state.supplierPayments
            .filter((p) => inRange(p.date))
            .map((p) => [
              p.paymentNumber,
              formatDate(p.date),
              state.parties.find((pt) => pt.id === p.partyId)?.partyName || '',
              p.paymentMode,
              p.referenceNumber || '-',
              p.isAdvance ? 'Yes' : 'No',
              formatINR(p.amount),
            ]),
        };

      case 'vehicle_trips':
        return {
          headers: ['Date', 'Type', 'Reference', 'Vehicle No', 'Driver', 'Party', 'Item', 'Quantity'],
          rows: getAllVehicleTrips(state)
            .filter((t) => inRange(t.date))
            .map((t) => [
              formatDate(t.date),
              t.tripType,
              t.referenceNumber,
              t.vehicleNumber,
              t.driverName,
              state.parties.find((p) => p.id === t.partyId)?.partyName || '',
              t.itemName,
              t.quantityDisplay,
            ]),
        };

      case 'vehicle_expenses':
        return {
          headers: ['Date', 'Vehicle No', 'Category', 'Description', 'Amount'],
          rows: state.vehicleExpenses
            .filter((e) => inRange(e.date))
            .map((e) => [
              formatDate(e.date),
              state.vehicles.find((v) => v.id === e.vehicleId)?.vehicleNumber || '',
              e.category,
              e.description,
              formatINR(e.amount),
            ]),
        };

      case 'production_efficiency':
        return {
          headers: ['Batch', 'Date', 'Product', 'Material Consumed (KG)', 'Total Mfg', 'Damaged', 'Net Good', 'Yield %'],
          rows: state.productionTransactions
            .filter((p) => inRange(p.date))
            .map((p) => {
              const eff = p.totalManufactured > 0 ? ((p.netGoodBricks / p.totalManufactured) * 100).toFixed(2) : '0';
              return [
                p.batchNumber,
                formatDate(p.date),
                state.products.find((pr) => pr.id === p.productId)?.name || '',
                p.normalizedConsumedKg,
                p.totalManufactured,
                p.damagedRejected,
                p.netGoodBricks,
                `${eff}%`,
              ];
            }),
        };

      case 'pnl':
        return {
          headers: ['Line Item', 'Category', 'Amount (INR)', 'Accounting Note'],
          rows: [
            ['Billed Sales Revenue', 'Revenue (Accrual)', formatINR(finSummary.sales), 'Includes unpaid & partial invoices'],
            ['Less: Credit Notes Issued', 'Revenue Adjustment', `-${formatINR(finSummary.creditNotes)}`, 'Breakage/return allowances'],
            ['Net Sales Revenue', 'Revenue', formatINR(finSummary.netRevenue), 'Sales minus Credit Notes'],
            ['Cash Actually Received from Customers', 'Cash Flow (Info)', formatINR(finSummary.cashReceived), 'Distinct from billed revenue'],
            ['Raw Material Purchases Billed', 'Direct Material Cost', formatINR(finSummary.purchases), 'Includes unpaid & partial bills'],
            ['Less: Debit Notes Received', 'Cost Adjustment', `-${formatINR(finSummary.debitNotes)}`, 'Supplier weight/quality deductions'],
            ['Net Raw Material Purchase Cost', 'Cost', formatINR(finSummary.netPurchaseCost), 'Purchases minus Debit Notes'],
            ['Cash Actually Paid to Suppliers', 'Cash Flow (Info)', formatINR(finSummary.cashPaid), 'Distinct from purchase bills'],
            ['Vehicle Operating Expenses', 'Logistics OpEx', formatINR(finSummary.vehicleOpEx), 'Fuel, maintenance, repair, insurance, permit'],
            ['Partial Operating Margin (Before Missing Costs)', 'Provisional P&L', formatINR(finSummary.partialOperatingMargin), 'Net Sales - Net Purchases - Vehicle OpEx'],
          ],
        };
    }
  }, [selectedReport, state, finSummary, period, fy, customFrom, customTo]);

  const activeTitle = REPORT_LIST.find((r) => r.key === selectedReport)?.label || 'Report';

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-blue-600" />
            Reports & Analytics
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            18 live operational & financial reports derived directly from transactions. Export CSV, Print, or save PDF.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportToCSV(`${selectedReport}.csv`, reportData.headers, reportData.rows)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Period Filter Strip */}
      <div className="no-print bg-white rounded-2xl p-3.5 border border-slate-200/80 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-slate-500 uppercase px-2">Period:</span>
        {(['All', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly', 'FY', 'Custom'] as PeriodMode[]).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              period === p ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {p === 'FY' ? 'Financial Year' : p}
          </button>
        ))}
        {period === 'FY' && (
          <select value={fy} onChange={(e) => setFy(e.target.value)} className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold">
            <option value="FY 2026-27">FY 2026-27</option>
            <option value="FY 2025-26">FY 2025-26</option>
          </select>
        )}
        {period === 'Custom' && (
          <div className="flex items-center gap-2">
            <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="px-2.5 py-1 text-xs border border-slate-200 rounded-xl" />
            <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="px-2.5 py-1 text-xs border border-slate-200 rounded-xl" />
          </div>
        )}
      </div>

      {/* Financial Summary Strip (Revenue vs Cash Received, Purchase vs Cash Paid) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Billed Sales', val: formatINR(finSummary.sales), cls: 'text-slate-900' },
          { label: 'Cash Received', val: formatINR(finSummary.cashReceived), cls: 'text-emerald-700' },
          { label: 'Billed Purchases', val: formatINR(finSummary.purchases), cls: 'text-slate-900' },
          { label: 'Cash Paid', val: formatINR(finSummary.cashPaid), cls: 'text-rose-600' },
          { label: 'Total Receivables', val: formatINR(finSummary.totalReceivables), cls: 'text-emerald-700' },
          { label: 'Total Payables', val: formatINR(finSummary.totalPayables), cls: 'text-rose-600' },
          { label: 'Net Party Bal.', val: formatINR(finSummary.netPartyBalance), cls: 'text-blue-700' },
          { label: 'Vehicle OpEx', val: formatINR(finSummary.vehicleOpEx), cls: 'text-amber-700' },
        ].map((c) => (
          <div key={c.label} className="bg-white rounded-2xl p-3 border border-slate-200/80">
            <p className="text-[10px] font-bold uppercase text-slate-500">{c.label}</p>
            <p className={`text-sm font-extrabold mt-1 tabular-nums ${c.cls}`}>{c.val}</p>
          </div>
        ))}
      </div>

      {/* Missing Cost Categories Callout for Profit & Loss Accuracy */}
      {selectedReport === 'pnl' && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Important Accounting Transparency Notice (Provisional Operating Margin)</p>
            <p className="mt-0.5">
              Unpaid invoices are NOT counted as cash received, and unpaid purchase bills are NOT counted as cash paid. The Partial Operating Margin ({formatINR(finSummary.partialOperatingMargin)}) accounts for Net Sales minus Net Raw Material Purchases and Vehicle Expenses, and explicitly excludes unrecorded cost categories: <strong>Kiln & Moulding Labour Wages, Electricity/Water Utilities, Land/Kiln Lease Rent, General Admin Overheads, and Machinery Depreciation</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Report Selector + Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="no-print lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-3 h-fit space-y-1">
          <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Select Report</p>
          {REPORT_LIST.map((r) => (
            <button
              key={r.key}
              onClick={() => setSelectedReport(r.key)}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                selectedReport === r.key
                  ? 'bg-[#111827] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="lg:col-span-9 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden print-container">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">{activeTitle}</h2>
              <p className="text-xs text-slate-500">
                {state.settings.businessName} • Period: {period} {period === 'FY' ? `(${fy})` : ''} • {reportData.rows.length} rows
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {reportData.headers.map((h) => (
                    <th key={h} className="px-4 py-3 font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.rows.length === 0 ? (
                  <tr>
                    <td colSpan={reportData.headers.length} className="px-4 py-10 text-center text-slate-400">
                      No records found for selected period.
                    </td>
                  </tr>
                ) : (
                  reportData.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-4 py-2.5 text-slate-800 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
