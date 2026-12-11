import React, { useEffect, useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  GstMode,
  InwardTransaction,
  OutwardTransaction,
  PurchaseRateUnit,
  SalesRateUnit,
  VehicleType,
  WeightUnit,
} from '../../types/erp';
import { getProductStock } from '../../utils/calculations';
import {
  addDaysISO,
  computePurchaseSubtotal,
  computeSalesSubtotal,
  formatINR,
  formatNumber,
  getTodayISO,
} from '../../utils/format';
import { Modal } from '../ui/Modal';

interface VehicleTripEditModalProps {
  open: boolean;
  onClose: () => void;
  editingInward: InwardTransaction | null;
  editingOutward: OutwardTransaction | null;
}

export const VehicleTripEditModal: React.FC<VehicleTripEditModalProps> = ({
  open,
  onClose,
  editingInward,
  editingOutward,
}) => {
  const { state, updateInwardAndPurchase, updateOutwardAndInvoice } = useERP();

  // ------------------ INWARD FORM STATE ------------------
  const [inwDate, setInwDate] = useState(getTodayISO());
  const [inwPartyId, setInwPartyId] = useState('');
  const [inwRawMaterialId, setInwRawMaterialId] = useState('');
  const [inwQuantity, setInwQuantity] = useState<number>(0);
  const [inwUnit, setInwUnit] = useState<WeightUnit>('TON');
  const [inwPurchaseRate, setInwPurchaseRate] = useState<number>(0);
  const [inwRateUnit, setInwRateUnit] = useState<PurchaseRateUnit>('Per TON');
  const [inwDiscount, setInwDiscount] = useState<number>(0);
  const [inwFreightCharges, setInwFreightCharges] = useState<number>(0);
  const [inwGstMode, setInwGstMode] = useState<GstMode>('CGST_SGST');
  const [inwTaxPercent, setInwTaxPercent] = useState<number>(5);
  const [inwPaymentDueDate, setInwPaymentDueDate] = useState(addDaysISO(getTodayISO(), 15));
  const [inwVehicleType, setInwVehicleType] = useState<VehicleType>('Own');
  const [inwVehicleId, setInwVehicleId] = useState<string>('');
  const [inwVehicleNumber, setInwVehicleNumber] = useState('');
  const [inwDriverName, setInwDriverName] = useState('');
  const [inwChallanNumber, setInwChallanNumber] = useState('');
  const [inwReceivingPartyId, setInwReceivingPartyId] = useState<string>('__FACTORY__');
  const [inwFactoryDeliveryAddress, setInwFactoryDeliveryAddress] = useState('');
  const [inwDeliveryPerson, setInwDeliveryPerson] = useState('');
  const [inwRemarks, setInwRemarks] = useState('');

  // ------------------ OUTWARD FORM STATE ------------------
  const [outDate, setOutDate] = useState(getTodayISO());
  const [outPartyId, setOutPartyId] = useState('');
  const [outDeliveryAddressId, setOutDeliveryAddressId] = useState<string>('');
  const [outProductId, setOutProductId] = useState('');
  const [outQuantity, setOutQuantity] = useState<number>(0);
  const [outSellingRate, setOutSellingRate] = useState<number>(8);
  const [outRateUnit, setOutRateUnit] = useState<SalesRateUnit>('Per Brick');
  const [outDiscount, setOutDiscount] = useState<number>(0);
  const [outAdditionalCharges, setOutAdditionalCharges] = useState<number>(0);
  const [outGstMode, setOutGstMode] = useState<GstMode>('CGST_SGST');
  const [outTaxPercent, setOutTaxPercent] = useState<number>(5);
  const [outDueDate, setOutDueDate] = useState(addDaysISO(getTodayISO(), 15));
  const [outVehicleType, setOutVehicleType] = useState<VehicleType>('Own');
  const [outVehicleId, setOutVehicleId] = useState<string>('');
  const [outVehicleNumber, setOutVehicleNumber] = useState('');
  const [outDriverName, setOutDriverName] = useState('');
  const [outChallanNumber, setOutChallanNumber] = useState('');
  const [outDeliveryPerson, setOutDeliveryPerson] = useState('');
  const [outRemarks, setOutRemarks] = useState('');

  useEffect(() => {
    if (!open) return;

    if (editingInward) {
      const bill = state.purchaseBills.find((b) => b.inwardTransactionId === editingInward.id);
      const matchedParty = state.parties.find((p) => p.partyName === editingInward.deliveryPerson);
      setInwDate(editingInward.date);
      setInwPartyId(editingInward.partyId);
      setInwRawMaterialId(editingInward.rawMaterialId);
      setInwQuantity(editingInward.quantity);
      setInwUnit(editingInward.unit);
      setInwPurchaseRate(editingInward.purchaseRate);
      setInwRateUnit(editingInward.rateUnit);
      setInwDiscount(editingInward.discount);
      setInwFreightCharges(editingInward.freightCharges);
      setInwGstMode(bill?.gstMode || 'CGST_SGST');
      setInwTaxPercent(editingInward.taxPercent);
      setInwPaymentDueDate(editingInward.paymentDueDate);
      setInwVehicleType(editingInward.vehicleType);
      setInwVehicleId(editingInward.vehicleId || '');
      setInwVehicleNumber(editingInward.vehicleNumber);
      setInwDriverName(editingInward.driverName);
      setInwChallanNumber(editingInward.challanNumber);
      setInwReceivingPartyId(matchedParty ? matchedParty.id : '__FACTORY__');
      setInwFactoryDeliveryAddress(editingInward.factoryDeliveryAddress);
      setInwDeliveryPerson(editingInward.deliveryPerson);
      setInwRemarks(editingInward.remarks || '');
    } else if (editingOutward) {
      const inv = state.salesInvoices.find((i) => i.outwardTransactionId === editingOutward.id);
      setOutDate(editingOutward.date);
      setOutPartyId(editingOutward.partyId);
      setOutDeliveryAddressId(editingOutward.deliveryAddressId || '');
      setOutProductId(editingOutward.productId);
      setOutQuantity(editingOutward.quantity);
      setOutSellingRate(editingOutward.sellingRate);
      setOutRateUnit(editingOutward.rateUnit);
      setOutDiscount(editingOutward.discount);
      setOutAdditionalCharges(editingOutward.additionalCharges);
      setOutGstMode(inv?.gstMode || 'CGST_SGST');
      setOutTaxPercent(editingOutward.taxPercent);
      setOutDueDate(inv?.dueDate || editingOutward.paymentDueDate);
      setOutVehicleType(editingOutward.vehicleType);
      setOutVehicleId(editingOutward.vehicleId || '');
      setOutVehicleNumber(editingOutward.vehicleNumber);
      setOutDriverName(editingOutward.driverName);
      setOutChallanNumber(editingOutward.challanNumber);
      setOutDeliveryPerson(editingOutward.deliveryPerson);
      setOutRemarks(editingOutward.remarks || '');
    }
  }, [open, editingInward, editingOutward, state.purchaseBills, state.salesInvoices, state.parties]);

  const suppliers = useMemo(
    () => state.parties.filter((p) => p.type === 'Supplier' || p.type === 'Both'),
    [state.parties]
  );
  const customers = useMemo(
    () => state.parties.filter((p) => p.type === 'Customer' || p.type === 'Both'),
    [state.parties]
  );

  const selectedInwSupplier = state.parties.find((p) => p.id === inwPartyId);
  const selectedInwCompany = state.companies.find((c) => c.id === selectedInwSupplier?.companyId);

  const selectedOutCustomer = state.parties.find((p) => p.id === outPartyId);
  const selectedOutCompany = state.companies.find((c) => c.id === selectedOutCustomer?.companyId);

  const outCustomerAddresses = useMemo(
    () => state.partyAddresses.filter((a) => a.partyId === outPartyId),
    [state.partyAddresses, outPartyId]
  );

  const inwReceivingPartyAddresses = useMemo(
    () =>
      inwReceivingPartyId && inwReceivingPartyId !== '__FACTORY__'
        ? state.partyAddresses.filter((a) => a.partyId === inwReceivingPartyId)
        : [],
    [state.partyAddresses, inwReceivingPartyId]
  );

  const selectedReceivingParty = useMemo(
    () => (inwReceivingPartyId !== '__FACTORY__' ? state.parties.find((p) => p.id === inwReceivingPartyId) : null),
    [state.parties, inwReceivingPartyId]
  );

  const formatAddrOption = (a: {
    addressName: string;
    fullAddress: string;
    city: string;
    state: string;
    pinCode: string;
  }) => `${a.addressName} — ${a.fullAddress}, ${a.city}, ${a.state}${a.pinCode ? ` - ${a.pinCode}` : ''}`;

  const handleReceivingPartyChange = (id: string) => {
    setInwReceivingPartyId(id);
    if (id === '__FACTORY__' || !id) {
      setInwDeliveryPerson(state.settings.defaultDeliveryPerson || state.settings.businessName || 'Own Factory');
      setInwFactoryDeliveryAddress(
        state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat'
      );
      return;
    }
    const party = state.parties.find((p) => p.id === id);
    if (party) {
      setInwDeliveryPerson(party.partyName);
      const addrs = state.partyAddresses.filter((a) => a.partyId === id);
      const def = addrs.find((a) => a.isDefault) || addrs[0];
      if (def) {
        setInwFactoryDeliveryAddress(formatAddrOption(def));
      } else {
        const partyAddr = [party.city, party.state].filter(Boolean).join(', ');
        setInwFactoryDeliveryAddress(partyAddr || '');
      }
    }
  };

  // Calculations
  const inwSubtotal = computePurchaseSubtotal(
    Number(inwQuantity) || 0,
    inwUnit,
    Number(inwPurchaseRate) || 0,
    inwRateUnit
  );
  const inwBaseTaxable = Math.max(0, inwSubtotal - (Number(inwDiscount) || 0) + (Number(inwFreightCharges) || 0));
  const inwTaxAmount = inwGstMode === 'NONE' ? 0 : (inwBaseTaxable * (Number(inwTaxPercent) || 0)) / 100;
  const inwFinalTotal = inwBaseTaxable + inwTaxAmount;

  const outSubtotal = computeSalesSubtotal(Number(outQuantity) || 0, Number(outSellingRate) || 0, outRateUnit);
  const outBaseTaxable = Math.max(0, outSubtotal - (Number(outDiscount) || 0) + (Number(outAdditionalCharges) || 0));
  const outTaxAmount = outGstMode === 'NONE' ? 0 : (outBaseTaxable * (Number(outTaxPercent) || 0)) / 100;
  const outFinalTotal = outBaseTaxable + outTaxAmount;

  const currentOutProductStock = getProductStock(state, outProductId);
  const maxDispatchable = editingOutward
    ? (currentOutProductStock?.availableStock ?? 0) +
      (editingOutward.productId === outProductId ? editingOutward.quantity : 0)
    : currentOutProductStock?.availableStock ?? 0;

  const handleInwardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInward) return;
    const effectiveDate = inwDate || getTodayISO();
    const ok = updateInwardAndPurchase(editingInward.id, {
      date: effectiveDate,
      partyId: inwPartyId,
      rawMaterialId: inwRawMaterialId,
      quantity: Number(inwQuantity) || 0,
      unit: inwUnit,
      purchaseRate: Number(inwPurchaseRate) || 0,
      rateUnit: inwRateUnit,
      discount: Number(inwDiscount) || 0,
      freightCharges: Number(inwFreightCharges) || 0,
      taxPercent: Number(inwTaxPercent) || 0,
      gstMode: inwGstMode,
      paymentDueDate: inwPaymentDueDate || effectiveDate,
      vehicleType: inwVehicleType,
      vehicleId: inwVehicleId || null,
      vehicleNumber: inwVehicleNumber.trim(),
      driverName: inwDriverName.trim(),
      challanNumber: inwChallanNumber.trim(),
      factoryDeliveryAddress: inwFactoryDeliveryAddress.trim(),
      deliveryPerson: inwDeliveryPerson.trim(),
      remarks: inwRemarks.trim() || undefined,
    });
    if (ok) onClose();
  };

  const handleOutwardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOutward) return;
    const effectiveDate = outDate || getTodayISO();
    const ok = updateOutwardAndInvoice(editingOutward.id, {
      date: effectiveDate,
      partyId: outPartyId,
      deliveryAddressId: outDeliveryAddressId || null,
      productId: outProductId,
      quantity: Number(outQuantity) || 0,
      unit: state.products.find((p) => p.id === outProductId)?.unit || editingOutward.unit || 'PCS',
      sellingRate: Number(outSellingRate) || 0,
      rateUnit: outRateUnit,
      discount: Number(outDiscount) || 0,
      additionalCharges: Number(outAdditionalCharges) || 0,
      taxPercent: Number(outTaxPercent) || 0,
      gstMode: outGstMode,
      paymentDueDate: outDueDate || effectiveDate,
      vehicleType: outVehicleType,
      vehicleId: outVehicleId || null,
      vehicleNumber: outVehicleNumber.trim(),
      driverName: outDriverName.trim(),
      challanNumber: outChallanNumber.trim(),
      deliveryPerson: outDeliveryPerson.trim(),
      remarks: outRemarks.trim() || undefined,
    });
    if (ok) onClose();
  };

  const title = editingInward
    ? `Edit Inward & Purchase: ${editingInward.inwardNumber}`
    : editingOutward
      ? `Edit Outward & Sales: ${editingOutward.outwardNumber}`
      : 'Edit Trip Entry';

  return (
    <Modal
      open={open && (Boolean(editingInward) || Boolean(editingOutward))}
      onClose={onClose}
      title={title}
      subtitle="Update entry directly from Vehicle Ledger — syncs Stock, Bill/Invoice, Party Ledger & Vehicle Ledger"
      maxWidth="5xl"
    >
      {editingInward && (
        <form noValidate onSubmit={handleInwardSubmit} className="space-y-2.5">
          {/* Row 1: Date, Supplier, Company, Challan, Due Date */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Inward Date</label>
              <input
                type="date"
                value={inwDate}
                onChange={(e) => setInwDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Supplier / Party</label>
              <select
                value={inwPartyId}
                onChange={(e) => setInwPartyId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
              >
                <option value="">-- Select Supplier --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.partyName} ({s.type})
                  </option>
                ))}
                {inwPartyId && !suppliers.some((s) => s.id === inwPartyId) && selectedInwSupplier && (
                  <option value={selectedInwSupplier.id}>
                    {selectedInwSupplier.partyName} ({selectedInwSupplier.type})
                  </option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Company Name (Auto)</label>
              <input
                readOnly
                value={selectedInwCompany ? selectedInwCompany.name : 'Other / No Company'}
                className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Challan No. (Optional)</label>
              <input
                value={inwChallanNumber}
                onChange={(e) => setInwChallanNumber(e.target.value)}
                placeholder="Optional challan no."
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Due Date</label>
              <input
                type="date"
                value={inwPaymentDueDate}
                onChange={(e) => setInwPaymentDueDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* Row 2: Material, Qty, Unit, Rate & Final Purchase Amt */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 p-2.5 rounded-2xl bg-slate-50 border border-slate-200 items-end">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Raw Material</label>
              <select
                value={inwRawMaterialId}
                onChange={(e) => {
                  const id = e.target.value;
                  setInwRawMaterialId(id);
                  const mat = state.rawMaterials.find((m) => m.id === id);
                  if (mat) {
                    setInwUnit(mat.preferredUnit);
                    setInwPurchaseRate(
                      mat.preferredUnit === 'TON' ? mat.defaultRatePerTon : mat.defaultRatePerTon / 1000
                    );
                    setInwRateUnit(mat.preferredUnit === 'TON' ? 'Per TON' : 'Per KG');
                  }
                }}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl"
              >
                <option value="">-- Select Raw Material --</option>
                {state.rawMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Quantity</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={inwQuantity || ''}
                onChange={(e) => setInwQuantity(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Unit</label>
              <select
                value={inwUnit}
                onChange={(e) => {
                  const u = e.target.value as WeightUnit;
                  setInwUnit(u);
                  setInwRateUnit(u === 'TON' ? 'Per TON' : 'Per KG');
                }}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl font-semibold"
              >
                <option value="TON">TON</option>
                <option value="KG">KG</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Rate (₹ / {inwUnit})</label>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={inwPurchaseRate || ''}
                  onChange={(e) => setInwPurchaseRate(Number(e.target.value))}
                  className="w-full pl-2.5 pr-12 py-1.5 text-sm bg-white border border-slate-200 rounded-xl font-semibold"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                  /{inwUnit}
                </span>
              </div>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-[#00254f] text-white flex flex-col justify-center">
              <p className="text-[10px] uppercase text-slate-300 leading-tight">Final Purchase Amt</p>
              <p className="text-base font-extrabold text-[#fe7702] tabular-nums leading-tight">
                {formatINR(inwFinalTotal)}
              </p>
            </div>
          </div>

          {/* Row 3: Discounts, Freight, GST */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-2.5 rounded-2xl bg-blue-50/40 border border-blue-100">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Discount</label>
              <input
                type="number"
                min={0}
                value={inwDiscount}
                onChange={(e) => setInwDiscount(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Freight / Charges</label>
              <input
                type="number"
                min={0}
                value={inwFreightCharges}
                onChange={(e) => setInwFreightCharges(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">GST Mode</label>
              <select
                value={inwGstMode}
                onChange={(e) => setInwGstMode(e.target.value as GstMode)}
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
              >
                <option value="CGST_SGST">CGST + SGST</option>
                <option value="IGST">IGST</option>
                <option value="NONE">No GST</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tax %</label>
              <input
                type="number"
                disabled={inwGstMode === 'NONE'}
                value={inwGstMode === 'NONE' ? 0 : inwTaxPercent}
                onChange={(e) => setInwTaxPercent(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* Row 4: Vehicle & Driver */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vehicle Type</label>
              <select
                value={inwVehicleType}
                onChange={(e) => {
                  const vt = e.target.value as VehicleType;
                  setInwVehicleType(vt);
                  const match = state.vehicles.find((v) => v.type === vt);
                  setInwVehicleId(match?.id || '');
                  setInwVehicleNumber(match?.vehicleNumber || '');
                }}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="Own">Own Vehicle</option>
                <option value="Hired">Hired Vehicle</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Registered Vehicle</label>
              <select
                value={inwVehicleId}
                onChange={(e) => {
                  const id = e.target.value;
                  setInwVehicleId(id);
                  const match = state.vehicles.find((v) => v.id === id);
                  if (match) {
                    setInwVehicleNumber(match.vehicleNumber);
                    setInwVehicleType(match.type);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="">-- Manual / None --</option>
                {state.vehicles
                  .filter((v) => v.type === inwVehicleType)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vehicleName || v.vehicleNumber || v.vehicleCode}
                    </option>
                  ))}
                {inwVehicleId &&
                  !state.vehicles.some((v) => v.id === inwVehicleId && v.type === inwVehicleType) &&
                  (() => {
                    const fallback = state.vehicles.find((v) => v.id === inwVehicleId);
                    return fallback ? (
                      <option value={fallback.id}>
                        {fallback.vehicleName || fallback.vehicleNumber || fallback.vehicleCode}
                      </option>
                    ) : null;
                  })()}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vehicle Number</label>
              <input
                value={inwVehicleNumber}
                onChange={(e) => setInwVehicleNumber(e.target.value.toUpperCase())}
                placeholder="GJ-16-XX-0000"
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl uppercase font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Driver Name</label>
              <input
                value={inwDriverName}
                onChange={(e) => setInwDriverName(e.target.value)}
                placeholder="Driver name"
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* Row 5: Receiving Person, Delivery Address & Remarks */}
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Receiving Person (Supplier / Customer)
              </label>
              <select
                value={inwReceivingPartyId}
                onChange={(e) => handleReceivingPartyChange(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="__FACTORY__">
                  Own Factory ({state.settings.defaultDeliveryPerson || state.settings.businessName || 'Plant'})
                </option>
                {state.parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.partyName} ({p.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Delivery Address {selectedReceivingParty ? `(${selectedReceivingParty.partyName})` : '(Own Factory)'}
              </label>
              <select
                value={inwFactoryDeliveryAddress}
                onChange={(e) => setInwFactoryDeliveryAddress(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
              >
                {inwReceivingPartyId === '__FACTORY__' ? (
                  <>
                    <option
                      value={
                        state.settings.defaultFactoryAddress ||
                        'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat'
                      }
                    >
                      Own Factory —{' '}
                      {state.settings.defaultFactoryAddress ||
                        'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat'}
                    </option>
                    {inwFactoryDeliveryAddress &&
                      inwFactoryDeliveryAddress !==
                        (state.settings.defaultFactoryAddress ||
                          'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat') && (
                        <option value={inwFactoryDeliveryAddress}>{inwFactoryDeliveryAddress}</option>
                      )}
                  </>
                ) : (
                  <>
                    {inwReceivingPartyAddresses.length === 0 ? (
                      <option value="">-- No registered address --</option>
                    ) : (
                      inwReceivingPartyAddresses.map((a) => {
                        const formatted = formatAddrOption(a);
                        return (
                          <option key={a.id} value={formatted}>
                            {formatted} {a.isDefault ? '(Default)' : ''}
                          </option>
                        );
                      })
                    )}
                    {inwFactoryDeliveryAddress &&
                      !inwReceivingPartyAddresses.some((a) => formatAddrOption(a) === inwFactoryDeliveryAddress) && (
                        <option value={inwFactoryDeliveryAddress}>{inwFactoryDeliveryAddress}</option>
                      )}
                  </>
                )}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Remarks</label>
              <input
                value={inwRemarks}
                onChange={(e) => setInwRemarks(e.target.value)}
                placeholder="Optional remarks or notes"
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-sm bg-slate-100 hover:bg-slate-200 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-1.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors"
            >
              Update Inward & Bill
            </button>
          </div>
        </form>
      )}

      {editingOutward && (
        <form noValidate onSubmit={handleOutwardSubmit} className="space-y-2.5">
          {/* Row 1: Date, Customer, Company & Delivery Address */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Dispatch Date</label>
              <input
                type="date"
                value={outDate}
                onChange={(e) => setOutDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Customer / Party</label>
              <select
                value={outPartyId}
                onChange={(e) => {
                  const id = e.target.value;
                  setOutPartyId(id);
                  const addrs = state.partyAddresses.filter((a) => a.partyId === id);
                  setOutDeliveryAddressId(addrs[0]?.id || '');
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              >
                <option value="">-- Select Customer --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.partyName} ({c.type})
                  </option>
                ))}
                {outPartyId && !customers.some((c) => c.id === outPartyId) && selectedOutCustomer && (
                  <option value={selectedOutCustomer.id}>
                    {selectedOutCustomer.partyName} ({selectedOutCustomer.type})
                  </option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Company (Auto)</label>
              <input
                readOnly
                value={selectedOutCompany ? selectedOutCompany.name : 'Other / No Company'}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-600"
              />
            </div>
            <div className="col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
                <MapPin className="w-3 h-3 text-blue-600" /> Delivery Address
              </label>
              <select
                value={outDeliveryAddressId}
                onChange={(e) => setOutDeliveryAddressId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
              >
                {outCustomerAddresses.length === 0 ? (
                  <option value="">No registered addresses</option>
                ) : (
                  outCustomerAddresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.addressName} — {a.fullAddress}, {a.city} ({a.isDefault ? 'Default' : 'Site'})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Row 2: Product, Quantity, Rate & Invoice Total */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 items-end">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Finished Product</label>
              <select
                value={outProductId}
                onChange={(e) => {
                  const id = e.target.value;
                  setOutProductId(id);
                  const prod = state.products.find((p) => p.id === id);
                  if (prod) {
                    setOutSellingRate(prod.defaultSellingRate);
                    setOutRateUnit(prod.defaultRateUnit);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
              >
                <option value="">-- Select Product --</option>
                {state.products.map((p) => {
                  const st = getProductStock(state, p.id);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} (Avail: {formatNumber(st?.availableStock ?? 0)} {p.unit})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Qty (Avail: {formatNumber(maxDispatchable)})
              </label>
              <input
                type="number"
                min={0}
                value={outQuantity || ''}
                onChange={(e) => setOutQuantity(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Rate & Unit</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={outSellingRate || ''}
                  onChange={(e) => setOutSellingRate(Number(e.target.value))}
                  className="w-24 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-semibold"
                />
                <select
                  value={outRateUnit}
                  onChange={(e) => setOutRateUnit(e.target.value as SalesRateUnit)}
                  className="flex-1 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
                >
                  <option value="Per Brick">/Brick</option>
                  <option value="Per 1000 Bricks">/1000</option>
                  <option value="Per NOS">/NOS</option>
                  <option value="Per TON">/TON</option>
                  <option value="Per KG">/KG</option>
                </select>
              </div>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-[#00254f] text-white flex flex-col justify-center">
              <p className="text-[10px] uppercase tracking-wider text-slate-300">Invoice Total</p>
              <p className="text-sm font-extrabold text-[#fe7702] tabular-nums">{formatINR(outFinalTotal)}</p>
            </div>
          </div>

          {/* Row 3: Discounts, Loading, Taxes, Due Date & Challan */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Discount</label>
              <input
                type="number"
                min={0}
                value={outDiscount}
                onChange={(e) => setOutDiscount(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Loading Cost</label>
              <input
                type="number"
                min={0}
                value={outAdditionalCharges}
                onChange={(e) => setOutAdditionalCharges(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">GST Mode</label>
              <select
                value={outGstMode}
                onChange={(e) => setOutGstMode(e.target.value as GstMode)}
                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-xl"
              >
                <option value="CGST_SGST">CGST + SGST</option>
                <option value="IGST">IGST</option>
                <option value="NONE">No GST</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tax %</label>
              <input
                type="number"
                disabled={outGstMode === 'NONE'}
                value={outGstMode === 'NONE' ? 0 : outTaxPercent}
                onChange={(e) => setOutTaxPercent(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Due Date</label>
              <input
                type="date"
                value={outDueDate}
                onChange={(e) => setOutDueDate(e.target.value)}
                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Challan No. (Opt.)</label>
              <input
                value={outChallanNumber}
                onChange={(e) => setOutChallanNumber(e.target.value)}
                placeholder="Optional challan no."
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* Row 4: Vehicle Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-2.5 rounded-xl bg-emerald-50/40 border border-emerald-100">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vehicle Type</label>
              <select
                value={outVehicleType}
                onChange={(e) => {
                  const vt = e.target.value as VehicleType;
                  setOutVehicleType(vt);
                  const match = state.vehicles.find((v) => v.type === vt);
                  setOutVehicleId(match?.id || '');
                  setOutVehicleNumber(match?.vehicleNumber || '');
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="Own">Own Vehicle</option>
                <option value="Hired">Hired Vehicle</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Registered Vehicle</label>
              <select
                value={outVehicleId}
                onChange={(e) => {
                  const id = e.target.value;
                  setOutVehicleId(id);
                  const match = state.vehicles.find((v) => v.id === id);
                  if (match) {
                    setOutVehicleNumber(match.vehicleNumber);
                    setOutVehicleType(match.type);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="">-- Manual / None --</option>
                {state.vehicles
                  .filter((v) => v.type === outVehicleType)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vehicleName || v.vehicleNumber || v.vehicleCode}
                    </option>
                  ))}
                {outVehicleId &&
                  !state.vehicles.some((v) => v.id === outVehicleId && v.type === outVehicleType) &&
                  (() => {
                    const fallback = state.vehicles.find((v) => v.id === outVehicleId);
                    return fallback ? (
                      <option value={fallback.id}>
                        {fallback.vehicleName || fallback.vehicleNumber || fallback.vehicleCode}
                      </option>
                    ) : null;
                  })()}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vehicle Number</label>
              <input
                value={outVehicleNumber}
                onChange={(e) => setOutVehicleNumber(e.target.value.toUpperCase())}
                placeholder="GJ-16-XX-0000"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl uppercase font-mono bg-white"
              />
            </div>
          </div>

          {/* Row 5: Driver, Delivery Person & Remarks */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Driver Name</label>
              <input
                value={outDriverName}
                onChange={(e) => setOutDriverName(e.target.value)}
                placeholder="Driver name"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Delivery Person (Customer)</label>
              <input
                value={outDeliveryPerson}
                onChange={(e) => setOutDeliveryPerson(e.target.value)}
                placeholder="Site supervisor / Contact"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Remarks</label>
              <input
                value={outRemarks}
                onChange={(e) => setOutRemarks(e.target.value)}
                placeholder="Delivery instructions / notes"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
            >
              Update Outward & Invoice
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
