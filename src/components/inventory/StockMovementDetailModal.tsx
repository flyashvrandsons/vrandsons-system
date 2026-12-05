import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Package,
  Truck,
  MapPin,
  Receipt,
  User,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Layers,
  FileText,
  Building,
  CheckCircle2,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useERP } from '../../context/ERPContext';
import { StockMovementRow } from '../../utils/calculations';
import { formatDate, formatINR, formatNumber } from '../../utils/format';

interface StockMovementDetailModalProps {
  open: boolean;
  onClose: () => void;
  movement: StockMovementRow | null;
}

export const StockMovementDetailModal: React.FC<StockMovementDetailModalProps> = ({
  open,
  onClose,
  movement,
}) => {
  const { state } = useERP();
  const navigate = useNavigate();

  if (!movement) return null;

  // Retrieve underlying entity based on movement type & sourceId / referenceNumber
  const inwardTxn =
    movement.movementType === 'Raw Material Inward'
      ? state.inwardTransactions.find((t) => t.id === movement.sourceId || t.inwardNumber === movement.referenceNumber)
      : null;

  const outwardTxn =
    movement.movementType === 'Finished Product Outward'
      ? state.outwardTransactions.find((o) => o.id === movement.sourceId || o.outwardNumber === movement.referenceNumber)
      : null;

  const prodTxn =
    movement.movementType === 'Brick Production' || movement.movementType === 'Raw Material Consumption'
      ? state.productionTransactions.find((p) => p.id === movement.sourceId || p.productionNumber === movement.referenceNumber)
      : null;

  const stockAdj =
    movement.movementType === 'Stock Adjustment'
      ? state.stockAdjustments.find((a) => a.id === movement.sourceId || a.adjustmentNumber === movement.referenceNumber)
      : null;

  const tripTxn = (state.tripEntries || []).find(
    (t) =>
      t.id === movement.sourceId ||
      `Trip ${t.bookNo}/${String(t.tripNo).padStart(3, '0')}` === movement.referenceNumber
  );
  const tripSupplier = tripTxn ? state.parties.find((p) => p.id === tripTxn.supplierPartyId) : null;
  const tripCustomer = tripTxn ? state.parties.find((p) => p.id === tripTxn.customerPartyId) : null;
  const tripBill = tripTxn?.purchaseBillId
    ? state.purchaseBills.find((b) => b.id === tripTxn.purchaseBillId)
    : null;
  const tripInvoice = tripTxn?.salesInvoiceId
    ? state.salesInvoices.find((i) => i.id === tripTxn.salesInvoiceId)
    : null;

  // Additional lookups for Inward
  const inwardSupplier = inwardTxn ? state.parties.find((p) => p.id === inwardTxn.partyId) : null;
  const inwardCompany = inwardTxn ? state.companies.find((c) => c.id === inwardTxn.companyId) : null;
  const inwardMaterial = inwardTxn
    ? state.products.find((p) => p.id === inwardTxn.rawMaterialId) ||
      state.rawMaterials.find((m) => m.id === inwardTxn.rawMaterialId)
    : null;
  const inwardBill = inwardTxn ? state.purchaseBills.find((b) => b.inwardTransactionId === inwardTxn.id) : null;
  const inwardPayments = inwardBill
    ? state.supplierPayments.filter((p) => p.allocations?.some((a) => a.purchaseBillId === inwardBill.id))
    : [];
  const inwardTotalPaid = inwardPayments.reduce((acc, p) => acc + p.amount, 0);

  // Additional lookups for Outward
  const outwardCustomer = outwardTxn ? state.parties.find((p) => p.id === outwardTxn.partyId) : null;
  const outwardCompany = outwardTxn ? state.companies.find((c) => c.id === outwardTxn.companyId) : null;
  const outwardProduct = outwardTxn ? state.products.find((p) => p.id === outwardTxn.productId) : null;
  const outwardInvoice = outwardTxn ? state.salesInvoices.find((i) => i.outwardTransactionId === outwardTxn.id) : null;
  const outwardAddress = outwardTxn ? state.partyAddresses.find((a) => a.id === outwardTxn.deliveryAddressId) : null;
  const outwardPayments = outwardInvoice
    ? state.customerPayments.filter((p) => p.allocations?.some((a) => a.invoiceId === outwardInvoice.id))
    : [];
  const outwardTotalPaid = outwardPayments.reduce((acc, p) => acc + p.amount, 0);

  // Additional lookups for Production
  const prodFinished = prodTxn ? state.products.find((p) => p.id === prodTxn.productId) : null;
  const prodMaterial = prodTxn ? state.rawMaterials.find((m) => m.id === prodTxn.rawMaterialId) : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Stock Movement Details — ${movement.referenceNumber}`}
      subtitle={`${movement.movementType} • Recorded on ${formatDate(movement.date)}`}
      maxWidth="5xl"
    >
      <div className="space-y-4">
        {/* Top Stock Impact Badge & Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-gradient-to-br from-slate-50 to-blue-50/50 border border-slate-200/80">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Item & Type</p>
            <p className="text-base font-extrabold text-slate-900 mt-0.5">{movement.itemName}</p>
            <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/80 text-slate-700">
              {tripTxn ? 'Unified Trip Item' : movement.itemType === 'RawMaterial' ? 'Raw Material' : 'Finished Product'}
            </span>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Transaction Qty</p>
            <p className="text-base font-extrabold text-blue-700 mt-0.5">
              {formatNumber(movement.quantity, 2)} {movement.unit}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">{movement.movementType}</p>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Stock Change</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              {movement.added > 0 ? (
                <>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <span className="text-base font-extrabold text-emerald-600">
                    +{formatNumber(movement.added, 2)} {movement.unit}
                  </span>
                </>
              ) : movement.deducted > 0 ? (
                <>
                  <TrendingDown className="w-4 h-4 text-rose-600" />
                  <span className="text-base font-extrabold text-rose-600">
                    -{formatNumber(movement.deducted, 2)} {movement.unit}
                  </span>
                </>
              ) : (
                <span className="text-base font-bold text-slate-500">0 ({movement.unit})</span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">Previous: {formatNumber(movement.previousStock, 2)} {movement.unit}</p>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Balance After Movement</p>
            <p className="text-base font-extrabold text-slate-900 mt-0.5">
              {formatNumber(movement.currentStock, 2)} {movement.unit}
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-semibold mt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Reconciled
            </span>
          </div>
        </div>

        {/* ----------------- COMPLETE A-TO-Z UNIFIED TRIP DETAILS ----------------- */}
        {tripTxn && (
          <div className="space-y-3">
            {/* Trip Header Metadata: Book No, Trip No, Slips, Vehicle & Driver */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#00254f] flex items-center gap-1.5 border-b border-slate-100 pb-2 mb-2.5">
                <Truck className="w-4 h-4 text-[#fe7702]" /> Complete Trip Summary (A to Z)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
                <div>
                  <span className="block text-[11px] text-slate-500">Book No (FY)</span>
                  <span className="font-bold text-slate-900">{tripTxn.bookNo}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Trip No</span>
                  <span className="font-mono font-extrabold text-[#00254f]">#{String(tripTxn.tripNo).padStart(3, '0')}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Inward Slip No</span>
                  <span className="font-mono font-semibold text-slate-800">{tripTxn.inwardSlipNo || '—'}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Outward Slip No</span>
                  <span className="font-mono font-semibold text-slate-800">{tripTxn.outwardSlipNo || '—'}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Gadi (Vehicle) No</span>
                  <span className="font-mono font-bold text-slate-900">{tripTxn.vehicleNumber || '—'}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Driver Name</span>
                  <span className="font-semibold text-slate-800">{tripTxn.driverName || '—'}</span>
                </div>
              </div>
            </div>

            {/* Inward & Outward Side-by-Side Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Item Inward (Pickup / Supplier) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#00254f] flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-blue-600" /> Item Inward (Pickup / Supplier)
                  </h4>
                  {tripBill && (
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                      Bill: {tripBill.purchaseNumber}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="sm:col-span-2">
                    <span className="block text-[11px] text-slate-500">Supplier Party</span>
                    <span className="font-bold text-slate-900">
                      {tripSupplier?.partyName || '—'}
                      {tripSupplier?.isSelf && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#00254f] text-white">SELF</span>
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Inward Date</span>
                    <span className="font-semibold text-slate-800">{formatDate(tripTxn.inwardDate)}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Item &amp; Qty</span>
                    <span className="font-bold text-slate-800">
                      {tripTxn.itemName} • {formatNumber(tripTxn.quantity, 2)} {tripTxn.unit}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Inward Rate</span>
                    <span className="font-semibold text-slate-800">{formatINR(tripTxn.inwardRate, true)} / {tripTxn.unit}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Loading Charges</span>
                    <span className="font-semibold text-slate-800">{formatINR(tripTxn.loadingCharges, true)}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Inward Total</span>
                    <span className="text-sm font-extrabold text-[#00254f]">{formatINR(tripTxn.inwardTotal, true)}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="block text-[11px] text-slate-500">Inward Payment Mode</span>
                    <span className="font-semibold text-slate-800">{tripTxn.inwardPaymentMode}</span>
                  </div>
                </div>
              </div>

              {/* Item Outward (Drop / Customer) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-emerald-600" /> Item Outward (Drop / Customer)
                  </h4>
                  {tripInvoice && (
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                      Inv: {tripInvoice.invoiceNumber}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="sm:col-span-2">
                    <span className="block text-[11px] text-slate-500">Customer Party</span>
                    <span className="font-bold text-slate-900">
                      {tripCustomer?.partyName || '—'}
                      {tripCustomer?.isSelf && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#fe7702] text-white">SELF</span>
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Outward Date</span>
                    <span className="font-semibold text-slate-800">{formatDate(tripTxn.outwardDate)}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Item &amp; Qty (Locked)</span>
                    <span className="font-bold text-slate-800">
                      {tripTxn.itemName} • {formatNumber(tripTxn.quantity, 2)} {tripTxn.unit}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Outward Selling Rate</span>
                    <span className="font-semibold text-slate-800">{formatINR(tripTxn.outwardRate, true)} / {tripTxn.unit}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Outward Slip No</span>
                    <span className="font-mono font-semibold text-slate-800">{tripTxn.outwardSlipNo || '—'}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Outward Total</span>
                    <span className="text-sm font-extrabold text-emerald-700">{formatINR(tripTxn.outwardTotal, true)}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Outward Payment</span>
                    <span className="font-semibold text-slate-800">{tripTxn.outwardPaymentMode}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Outward Remark</span>
                    <span className="font-medium text-slate-700">{tripTxn.outwardRemarks || '—'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Trip Expenses Breakdown Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Trip Expenses Breakdown ({tripTxn.expenses.length} items)
                </h4>
                <span className="text-xs font-extrabold text-rose-600">
                  Total Expenses: {formatINR(tripTxn.totalExpense, true)}
                </span>
              </div>
              {tripTxn.expenses.length === 0 ? (
                <p className="px-4 py-3 text-xs text-slate-400">No extra trip expenses were logged for this trip.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 border-b border-slate-100 text-[10px] font-bold uppercase text-slate-500">
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Expense Detail</th>
                        <th className="px-3 py-2">Remark</th>
                        <th className="px-3 py-2">Party</th>
                        <th className="px-3 py-2">Payment Mode</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {tripTxn.expenses.map((ex, idx) => {
                        const expParty = ex.partyId
                          ? state.parties.find((p) => p.id === ex.partyId)?.partyName || '—'
                          : '—';
                        return (
                          <tr key={ex.id}>
                            <td className="px-3 py-2 font-mono text-slate-500">{ex.lineNo || idx + 1}</td>
                            <td className="px-3 py-2 font-semibold text-slate-900">{ex.expenseTopic}</td>
                            <td className="px-3 py-2 text-slate-600">{ex.remark || '—'}</td>
                            <td className="px-3 py-2 text-slate-700">{expParty}</td>
                            <td className="px-3 py-2 text-slate-700">{ex.paymentMode}</td>
                            <td className="px-3 py-2 text-right font-bold text-rose-600">{formatINR(ex.amount, true)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ----------------- INWARD TRANSACTION DETAILS ----------------- */}
        {inwardTxn && (
          <div className="space-y-4">
            {/* Party & Inward Identifiers */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <User className="w-4 h-4 text-blue-600" /> Supplier & Entity Information
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Supplier Name</span>
                  <span className="font-bold text-slate-900">{inwardSupplier?.partyName || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Company (Group)</span>
                  <span className="font-semibold text-slate-800">{inwardCompany?.name || 'Other / No Company'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Phone / Mobile</span>
                  <span className="font-semibold text-slate-800">{inwardSupplier?.mobile || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">GSTIN</span>
                  <span className="font-mono text-xs font-semibold text-slate-800">{inwardSupplier?.gstNumber || 'Unregistered'}</span>
                </div>
              </div>
            </div>

            {/* Financial & Billing Breakdown */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Receipt className="w-4 h-4 text-emerald-600" /> Purchase Billing & Rates
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Purchase Bill No</span>
                  <span className="font-mono text-xs font-bold text-blue-600">{inwardBill?.purchaseNumber || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Purchase Rate</span>
                  <span className="font-bold text-slate-900">{formatINR(inwardTxn.purchaseRate)} ({inwardTxn.rateUnit})</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Subtotal</span>
                  <span className="font-semibold text-slate-800">{formatINR(inwardTxn.subtotal)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Discount</span>
                  <span className="font-semibold text-slate-800">{formatINR(inwardTxn.discount)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Freight / Transport</span>
                  <span className="font-semibold text-slate-800">{formatINR(inwardTxn.freightCharges)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">GST Mode & Tax</span>
                  <span className="font-semibold text-slate-800">{inwardTxn.taxPercent}% ({formatINR(inwardTxn.taxAmount)})</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Total Purchase Amount</span>
                  <span className="text-base font-extrabold text-emerald-600">{formatINR(inwardTxn.finalAmount)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Payment Due Date</span>
                  <span className="font-semibold text-slate-800">{formatDate(inwardTxn.paymentDueDate)}</span>
                </div>
              </div>

              {/* Payment Settlement History */}
              <div className="pt-2 border-t border-slate-100">
                <span className="block text-xs text-slate-500 mb-1">Settlement Status</span>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-bold text-slate-800">Paid: {formatINR(inwardTotalPaid)}</span>
                  <span className="text-slate-400">•</span>
                  <span className={`font-bold ${inwardTxn.finalAmount - inwardTotalPaid <= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    Pending: {formatINR(Math.max(0, inwardTxn.finalAmount - inwardTotalPaid))}
                  </span>
                  {inwardPayments.map((p) => (
                    <span key={p.id} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {formatINR(p.amount)} via {p.paymentMode} {p.referenceNumber ? `(${p.referenceNumber})` : ''}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Logistics & Delivery Details */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Truck className="w-4 h-4 text-purple-600" /> Logistics, Vehicle & Receiving
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Vehicle Type & No</span>
                  <span className="font-bold text-slate-900">{inwardTxn.vehicleNumber || '—'} ({inwardTxn.vehicleType})</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Driver Name</span>
                  <span className="font-semibold text-slate-800">{inwardTxn.driverName || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Challan Number</span>
                  <span className="font-mono font-semibold text-slate-800">{inwardTxn.challanNumber || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Receiving Person</span>
                  <span className="font-semibold text-slate-800">{inwardTxn.deliveryPerson || '—'}</span>
                </div>
                <div className="sm:col-span-4">
                  <span className="block text-xs text-slate-500">Delivery Address / Destination</span>
                  <span className="font-medium text-slate-800">{inwardTxn.factoryDeliveryAddress || '—'}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ----------------- OUTWARD TRANSACTION DETAILS ----------------- */}
        {outwardTxn && (
          <div className="space-y-4">
            {/* Customer Information */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <User className="w-4 h-4 text-blue-600" /> Customer & Entity Information
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Customer Name</span>
                  <span className="font-bold text-slate-900">{outwardCustomer?.partyName || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Company (Group)</span>
                  <span className="font-semibold text-slate-800">{outwardCompany?.name || 'Other / No Company'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Phone / Mobile</span>
                  <span className="font-semibold text-slate-800">{outwardCustomer?.mobile || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">GSTIN</span>
                  <span className="font-mono text-xs font-semibold text-slate-800">{outwardCustomer?.gstNumber || 'Unregistered'}</span>
                </div>
              </div>
            </div>

            {/* Sales Invoice & Rates */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Receipt className="w-4 h-4 text-emerald-600" /> Sales Invoice & Financials
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Tax Invoice No</span>
                  <span className="font-mono text-xs font-bold text-blue-600">{outwardInvoice?.invoiceNumber || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Selling Rate</span>
                  <span className="font-bold text-slate-900">{formatINR(outwardTxn.sellingRate)} ({outwardTxn.rateUnit})</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Subtotal</span>
                  <span className="font-semibold text-slate-800">{formatINR(outwardTxn.subtotal)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Discount</span>
                  <span className="font-semibold text-slate-800">{formatINR(outwardTxn.discount)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Loading / Transport Cost</span>
                  <span className="font-semibold text-slate-800">{formatINR(outwardTxn.additionalCharges)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">GST Mode & Tax</span>
                  <span className="font-semibold text-slate-800">{outwardTxn.taxPercent}% ({formatINR(outwardTxn.taxAmount)})</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Final Invoice Amount</span>
                  <span className="text-base font-extrabold text-blue-600">{formatINR(outwardTxn.finalAmount)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Payment Due Date</span>
                  <span className="font-semibold text-slate-800">{formatDate(outwardInvoice?.dueDate || outwardTxn.paymentDueDate)}</span>
                </div>
              </div>

              {/* Payment Settlement History */}
              <div className="pt-2 border-t border-slate-100">
                <span className="block text-xs text-slate-500 mb-1">Receipt & Settlement Status</span>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-bold text-slate-800">Received: {formatINR(outwardTotalPaid)}</span>
                  <span className="text-slate-400">•</span>
                  <span className={`font-bold ${outwardTxn.finalAmount - outwardTotalPaid <= 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                    Balance Pending: {formatINR(Math.max(0, outwardTxn.finalAmount - outwardTotalPaid))}
                  </span>
                  {outwardPayments.map((p) => (
                    <span key={p.id} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {formatINR(p.amount)} via {p.paymentMode} {p.referenceNumber ? `(${p.referenceNumber})` : ''}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Logistics & Site Address */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Truck className="w-4 h-4 text-purple-600" /> Dispatch Logistics & Customer Site Address
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Vehicle Type & No</span>
                  <span className="font-bold text-slate-900">{outwardTxn.vehicleNumber || '—'} ({outwardTxn.vehicleType})</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Driver Name</span>
                  <span className="font-semibold text-slate-800">{outwardTxn.driverName || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Challan Number</span>
                  <span className="font-mono font-semibold text-slate-800">{outwardTxn.challanNumber || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Delivery Contact (Customer)</span>
                  <span className="font-semibold text-slate-800">{outwardTxn.deliveryPerson || '—'}</span>
                </div>
                <div className="sm:col-span-4">
                  <span className="block text-xs text-slate-500">Customer Delivery Address / Site</span>
                  <span className="font-medium text-slate-800">
                    {outwardAddress
                      ? `${outwardAddress.addressName} — ${outwardAddress.fullAddress}, ${outwardAddress.city}, ${outwardAddress.state}`
                      : outwardTxn.deliveryAddressId || '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ----------------- PRODUCTION TRANSACTION DETAILS ----------------- */}
        {prodTxn && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Layers className="w-4 h-4 text-amber-600" /> Brick Production Batch Details
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Production Entry No</span>
                  <span className="font-mono text-xs font-bold text-blue-600">{prodTxn.productionNumber}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Batch Number</span>
                  <span className="font-mono text-xs font-bold text-slate-900">{prodTxn.batchNumber}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Finished Product</span>
                  <span className="font-bold text-slate-900">{prodFinished?.name || '—'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Date</span>
                  <span className="font-semibold text-slate-800">{formatDate(prodTxn.date)}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Total Molded / Manufactured</span>
                  <span className="font-bold text-slate-900">{formatNumber(prodTxn.totalManufactured)} PCS</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Damaged / Rejected</span>
                  <span className="font-bold text-rose-600">{formatNumber(prodTxn.damagedRejected)} PCS</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Net Good Bricks (Ready Stock)</span>
                  <span className="text-base font-extrabold text-emerald-600">{formatNumber(prodTxn.netGoodBricks)} PCS</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Raw Material Consumed</span>
                  <span className="font-bold text-slate-900">
                    {prodMaterial?.name}: {formatNumber(prodTxn.rawMaterialConsumed)} {prodTxn.consumptionUnit} ({formatNumber(prodTxn.normalizedConsumedKg)} KG)
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ----------------- STOCK ADJUSTMENT DETAILS ----------------- */}
        {stockAdj && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <FileText className="w-4 h-4 text-blue-600" /> Stock Adjustment Record
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <span className="block text-xs text-slate-500">Adjustment No</span>
                <span className="font-mono text-xs font-bold text-blue-600">{stockAdj.adjustmentNumber}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-500">Direction & Quantity</span>
                <span className={`font-extrabold ${stockAdj.direction === 'Add' ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {stockAdj.direction === 'Add' ? '+' : '-'}{formatNumber(stockAdj.displayQty)} {stockAdj.displayUnit}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-500">Normalized Base Qty</span>
                <span className="font-semibold text-slate-800">{formatNumber(stockAdj.quantityNormalized)}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-500">Date</span>
                <span className="font-semibold text-slate-800">{formatDate(stockAdj.date)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Remarks Section */}
        <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-slate-400" /> Remarks / Notes Entered
          </p>
          <p className="text-sm text-slate-700 bg-white p-3 rounded-xl border border-slate-200/60 font-mono">
            {movement.remarks || 'No specific remarks recorded for this movement.'}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate(movement.sourceRoute);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-xs"
          >
            Open in Source Module <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
