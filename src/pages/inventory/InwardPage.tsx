import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownToLine, Plus, Pencil, Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  GstMode,
  InwardTransaction,
  PartyType,
  PaymentMode,
  PurchaseRateUnit,
  VehicleType,
  WeightUnit,
} from '../../types/erp';
import { getPurchaseBillFinancials } from '../../utils/calculations';
import {
  addDaysISO,
  computePurchaseSubtotal,
  formatDate,
  formatINR,
  formatNumber,
  getFinancialYear,
  getTodayISO,
} from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { PartyFormModal } from '../../components/parties/PartyFormModal';
import { PaymentModeSelector } from '../../components/ui/PaymentModeSelector';

export const InwardPage: React.FC = () => {
  const {
    state,
    addRawMaterial,
    addVehicle,
    addParty,
    addAddress,
    updateSettings,
    createInwardAndPurchase,
    updateInwardAndPurchase,
    deleteInwardAndPurchase,
    requestConfirm,
  } = useERP();
  const [searchParams, setSearchParams] = useSearchParams();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InwardTransaction | null>(null);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [quickRmOpen, setQuickRmOpen] = useState(false);
  const [quickRmName, setQuickRmName] = useState('');
  const [quickRmCat, setQuickRmCat] = useState('Clay & Soil');
  const [quickRmUnit, setQuickRmUnit] = useState<WeightUnit>('TON');
  const [quickRmRate, setQuickRmRate] = useState(900);
  const [quickVehOpen, setQuickVehOpen] = useState(false);
  const [quickVehName, setQuickVehName] = useState('');
  const [quickVehNum, setQuickVehNum] = useState('');
  const [quickVehType, setQuickVehType] = useState<VehicleType>('Own');
  const [quickVehOwner, setQuickVehOwner] = useState('');

  // Quick Add Receiving Person & Address
  const [quickPersonOpen, setQuickPersonOpen] = useState(false);
  const [quickPersonName, setQuickPersonName] = useState('');
  const [quickPersonType, setQuickPersonType] = useState<PartyType>('Customer');
  const [quickPersonPhone, setQuickPersonPhone] = useState('');
  const [quickPersonAddress, setQuickPersonAddress] = useState('');
  const [quickPersonCity, setQuickPersonCity] = useState('Dahej');
  const [recPersonModalOpen, setRecPersonModalOpen] = useState(false);

  const [quickAddrOpen, setQuickAddrOpen] = useState(false);
  const [quickAddrName, setQuickAddrName] = useState('');
  const [quickAddrFull, setQuickAddrFull] = useState('');
  const [quickAddrCity, setQuickAddrCity] = useState('Dahej');
  const [quickAddrPin, setQuickAddrPin] = useState('');
  const [quickAddrContact, setQuickAddrContact] = useState('');
  const [quickAddrPhone, setQuickAddrPhone] = useState('');

  const suppliers = useMemo(
    () => state.parties.filter((p) => p.type === 'Supplier' || p.type === 'Both'),
    [state.parties]
  );

  // Form states
  const [date, setDate] = useState(getTodayISO());
  const [partyId, setPartyId] = useState('');
  const [rawMaterialId, setRawMaterialId] = useState('');
  const [quantity, setQuantity] = useState<number>(0);
  const [unit, setUnit] = useState<WeightUnit>('TON');
  const [purchaseRate, setPurchaseRate] = useState<number>(0);
  const [rateUnit, setRateUnit] = useState<PurchaseRateUnit>('Per TON');
  const [discount, setDiscount] = useState<number>(0);
  const [freightCharges, setFreightCharges] = useState<number>(0);
  const [gstMode, setGstMode] = useState<GstMode>('CGST_SGST');
  const [taxPercent, setTaxPercent] = useState<number>(5);
  const [paymentDueDate, setPaymentDueDate] = useState(addDaysISO(getTodayISO(), 15));
  const [vehicleType, setVehicleType] = useState<VehicleType>('Own');
  const [vehicleId, setVehicleId] = useState<string>('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [challanNumber, setChallanNumber] = useState('');
  const [receivingPartyId, setReceivingPartyId] = useState<string>('__FACTORY__');
  const [factoryDeliveryAddress, setFactoryDeliveryAddress] = useState('');
  const [deliveryPerson, setDeliveryPerson] = useState('');
  const [remarks, setRemarks] = useState('');
  const [initialAmountPaid, setInitialAmountPaid] = useState<number>(0);
  const [initialPaymentMode, setInitialPaymentMode] = useState<PaymentMode>('Bank Transfer');
  const [initialPaymentRef, setInitialPaymentRef] = useState('');

  const formatAddrOption = (a: { addressName: string; fullAddress: string; city: string; state: string; pinCode: string }) =>
    `${a.addressName} — ${a.fullAddress}, ${a.city}, ${a.state}${a.pinCode ? ` - ${a.pinCode}` : ''}`;

  const selectedReceivingParty = useMemo(
    () => (receivingPartyId !== '__FACTORY__' ? state.parties.find((p) => p.id === receivingPartyId) : null),
    [state.parties, receivingPartyId]
  );

  const receivingPartyAddresses = useMemo(
    () => (receivingPartyId && receivingPartyId !== '__FACTORY__' ? state.partyAddresses.filter((a) => a.partyId === receivingPartyId) : []),
    [state.partyAddresses, receivingPartyId]
  );

  const handleReceivingPartyChange = (id: string) => {
    setReceivingPartyId(id);
    if (id === '__FACTORY__' || !id) {
      setDeliveryPerson(state.settings.defaultDeliveryPerson || state.settings.businessName || 'Own Factory');
      setFactoryDeliveryAddress(state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat');
      return;
    }
    const party = state.parties.find((p) => p.id === id);
    if (party) {
      setDeliveryPerson(party.partyName);
      const addrs = state.partyAddresses.filter((a) => a.partyId === id);
      const def = addrs.find((a) => a.isDefault) || addrs[0];
      if (def) {
        setFactoryDeliveryAddress(formatAddrOption(def));
      } else {
        const partyAddr = [party.city, party.state].filter(Boolean).join(', ');
        setFactoryDeliveryAddress(partyAddr || '');
      }
    }
  };

  const openNew = () => {
    setEditing(null);
    const today = getTodayISO();
    const defaultMat = state.rawMaterials[0];
    const defaultOwnVeh = state.vehicles.find((v) => v.type === 'Own');
    const defaultSup = suppliers[0] || state.parties[0];
    setDate(today);
    setPartyId(suppliers[0]?.id || '');
    setRawMaterialId(defaultMat?.id || '');
    setQuantity(10);
    setUnit(defaultMat?.preferredUnit || 'TON');
    setPurchaseRate(defaultMat?.defaultRatePerTon || 900);
    setRateUnit((defaultMat?.preferredUnit || 'TON') === 'KG' ? 'Per KG' : 'Per TON');
    setDiscount(0);
    setFreightCharges(0);
    setGstMode(state.settings.gstEnabled ? state.settings.gstMode : 'NONE');
    setTaxPercent(5);
    setPaymentDueDate(addDaysISO(today, state.settings.defaultPaymentTermsDays || 15));
    setVehicleType(state.settings.defaultVehicleType || 'Own');
    setVehicleId(defaultOwnVeh?.id || '');
    setVehicleNumber(defaultOwnVeh?.vehicleNumber || '');
    setDriverName('');
    setChallanNumber('');
    handleReceivingPartyChange('__FACTORY__');
    setRemarks('');
    setInitialAmountPaid(0);
    setInitialPaymentMode('Bank Transfer');
    setInitialPaymentRef('');
    setModalOpen(true);
  };

  const openEdit = (inw: InwardTransaction) => {
    const bill = state.purchaseBills.find((b) => b.inwardTransactionId === inw.id);
    const matchedParty = state.parties.find((p) => p.partyName === inw.deliveryPerson);
    setEditing(inw);
    setDate(inw.date);
    setPartyId(inw.partyId);
    setRawMaterialId(inw.rawMaterialId);
    setQuantity(inw.quantity);
    setUnit(inw.unit);
    setPurchaseRate(inw.purchaseRate);
    setRateUnit(inw.rateUnit);
    setDiscount(inw.discount);
    setFreightCharges(inw.freightCharges);
    setGstMode(bill?.gstMode || 'CGST_SGST');
    setTaxPercent(inw.taxPercent);
    setPaymentDueDate(inw.paymentDueDate);
    setVehicleType(inw.vehicleType);
    setVehicleId(inw.vehicleId || '');
    setVehicleNumber(inw.vehicleNumber);
    setDriverName(inw.driverName);
    setChallanNumber(inw.challanNumber);
    setReceivingPartyId(matchedParty ? matchedParty.id : '__FACTORY__');
    setFactoryDeliveryAddress(inw.factoryDeliveryAddress);
    setDeliveryPerson(inw.deliveryPerson);
    setRemarks(inw.remarks || '');
    setInitialAmountPaid(0);
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openNew();
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const selectedParty = state.parties.find((p) => p.id === partyId);
  const selectedCompany = state.companies.find((c) => c.id === selectedParty?.companyId);

  const subtotal = computePurchaseSubtotal(quantity || 0, unit, purchaseRate || 0, unit === 'KG' ? 'Per KG' : 'Per TON');
  const taxable = Math.max(0, subtotal - (discount || 0) + (freightCharges || 0));
  const taxAmt = gstMode === 'NONE' ? 0 : (taxable * (taxPercent || 0)) / 100;
  const finalTotal = Math.round((taxable + taxAmt) * 100) / 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      date,
      partyId,
      rawMaterialId,
      quantity: Number(quantity),
      unit,
      purchaseRate: Number(purchaseRate),
      rateUnit: (unit === 'KG' ? 'Per KG' : 'Per TON') as PurchaseRateUnit,
      discount: Number(discount) || 0,
      freightCharges: Number(freightCharges) || 0,
      taxPercent: Number(taxPercent) || 0,
      gstMode,
      paymentDueDate,
      vehicleType,
      vehicleId: vehicleId || null,
      vehicleNumber: vehicleNumber.trim(),
      driverName: driverName.trim(),
      challanNumber: challanNumber.trim(),
      factoryDeliveryAddress: factoryDeliveryAddress.trim(),
      deliveryPerson: deliveryPerson.trim(),
      remarks: remarks.trim() || undefined,
      initialAmountPaid: !editing ? Number(initialAmountPaid) || 0 : undefined,
      initialPaymentMode,
      initialPaymentRef: initialPaymentRef.trim() || undefined,
    };
    const ok = editing
      ? updateInwardAndPurchase(editing.id, payload)
      : createInwardAndPurchase(payload);
    if (ok) setModalOpen(false);
  };

  const rows = useMemo(() => {
    return state.inwardTransactions.map((inw) => {
      const party = state.parties.find((p) => p.id === inw.partyId);
      const company = state.companies.find((c) => c.id === inw.companyId);
      const mat = state.rawMaterials.find((m) => m.id === inw.rawMaterialId);
      const bill = state.purchaseBills.find((b) => b.inwardTransactionId === inw.id);
      const fin = bill ? getPurchaseBillFinancials(state, bill) : null;
      return {
        inw,
        partyName: party?.partyName || 'Unknown',
        companyName: company?.name || 'Other / No Company',
        materialName: mat?.name || 'Unknown',
        purchaseNumber: bill?.purchaseNumber || '-',
        paid: fin?.settledAmount ?? 0,
        pending: fin?.pendingAmount ?? inw.finalAmount,
        status: fin?.status ?? 'Unpaid',
      };
    });
  }, [state]);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    {
      key: 'num',
      header: 'Inward / Bill No.',
      sortValue: (r) => r.inw.inwardNumber,
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-bold text-slate-900">{r.inw.inwardNumber}</p>
          <p className="font-mono text-[11px] text-blue-600">{r.purchaseNumber}</p>
        </div>
      ),
    },
    { key: 'date', header: 'Date', sortValue: (r) => r.inw.date, render: (r) => formatDate(r.inw.date) },
    {
      key: 'supplier',
      header: 'Supplier & Company',
      sortValue: (r) => r.partyName,
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.partyName}</p>
          <p className="text-xs text-slate-500">{r.companyName}</p>
        </div>
      ),
    },
    {
      key: 'mat',
      header: 'Raw Material',
      sortValue: (r) => r.materialName,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.materialName}</p>
          <p className="text-xs text-slate-500">
            {formatNumber(r.inw.quantity, 2)} {r.inw.unit} @ {formatINR(r.inw.purchaseRate)} ({r.inw.rateUnit})
          </p>
        </div>
      ),
    },
    {
      key: 'veh',
      header: 'Vehicle / Challan',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-700">{r.inw.vehicleNumber || '—'}</p>
          <p className="text-slate-500">Challan: {r.inw.challanNumber || '—'}</p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total Amt',
      align: 'right',
      sortValue: (r) => r.inw.finalAmount,
      render: (r) => <span className="font-bold text-slate-900">{formatINR(r.inw.finalAmount)}</span>,
    },
    {
      key: 'pending',
      header: 'Pending',
      align: 'right',
      sortValue: (r) => r.pending,
      render: (r) => (
        <span className={`font-semibold ${r.pending > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
          {formatINR(r.pending)}
        </span>
      ),
    },
    { key: 'status', header: 'Payment', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => openEdit(r.inw)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Inward & Purchase Bill',
                message: `Delete ${r.inw.inwardNumber} and linked ${r.purchaseNumber}? Stock & supplier payable will be reversed.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteInwardAndPurchase(r.inw.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ArrowDownToLine className="w-6 h-6 text-blue-600" />
            Raw Material Inward & Purchase Entry
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Saving an inward entry increases raw material stock, creates the linked Purchase Bill, and updates Supplier Payable.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> Add Raw Material Inward
        </button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.inw.id}
        dateAccessor={(r) => r.inw.date}
        searchPlaceholder="Search inward no, bill no, supplier, material, challan..."
        searchFilter={(r, q) =>
          r.inw.inwardNumber.toLowerCase().includes(q) ||
          r.purchaseNumber.toLowerCase().includes(q) ||
          r.partyName.toLowerCase().includes(q) ||
          r.materialName.toLowerCase().includes(q) ||
          r.inw.challanNumber.toLowerCase().includes(q)
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Inward (${editing.inwardNumber})` : 'New Raw Material Inward & Purchase'}
        subtitle={`Financial Year: ${getFinancialYear(date)}`}
        maxWidth="4xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Inward Date *</label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Supplier / Party *</label>
                <button
                  type="button"
                  onClick={() => setPartyModalOpen(true)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  + Add New Party
                </button>
              </div>
              <select required value={partyId} onChange={(e) => setPartyId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="">-- Select Supplier --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.partyName} ({s.type})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name (Auto)</label>
              <input readOnly value={selectedCompany ? selectedCompany.name : 'Other / No Company'} className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-600" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Raw Material *</label>
                <button
                  type="button"
                  onClick={() => setQuickRmOpen((v) => !v)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  {quickRmOpen ? 'Close Quick Add' : '+ Add New Material'}
                </button>
              </div>
              <select
                required
                value={rawMaterialId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRawMaterialId(id);
                  const mat = state.rawMaterials.find((m) => m.id === id);
                  if (mat) {
                    setUnit(mat.preferredUnit);
                    setPurchaseRate(mat.preferredUnit === 'TON' ? mat.defaultRatePerTon : mat.defaultRatePerTon / 1000);
                    setRateUnit(mat.preferredUnit === 'TON' ? 'Per TON' : 'Per KG');
                  }
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
              >
                <option value="">
                  {state.rawMaterials.length === 0 ? '-- No Raw Materials (Click + Add New Material) --' : '-- Select Raw Material --'}
                </option>
                {state.rawMaterials.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity *</label>
              <input type="number" required min={0.01} step="0.01" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-bold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Unit *</label>
              <select
                value={unit}
                onChange={(e) => {
                  const u = e.target.value as WeightUnit;
                  setUnit(u);
                  setRateUnit(u === 'TON' ? 'Per TON' : 'Per KG');
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold"
              >
                <option value="TON">TON</option>
                <option value="KG">KG</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Rate (₹ / {unit}) *</label>
              <div className="relative">
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  value={purchaseRate}
                  onChange={(e) => setPurchaseRate(Number(e.target.value))}
                  className="w-full pl-3 pr-14 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                  /{unit}
                </span>
              </div>
            </div>
          </div>

          {quickRmOpen && (
            <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
              <p className="text-xs font-bold text-blue-900">Quick Add New Raw Material</p>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                <input
                  value={quickRmName}
                  onChange={(e) => setQuickRmName(e.target.value)}
                  placeholder="Material Name (e.g. Red Clay)"
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                />
                <select
                  value={quickRmCat}
                  onChange={(e) => setQuickRmCat(e.target.value)}
                  className="px-2.5 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                >
                  {state.settings.materialCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={quickRmUnit}
                  onChange={(e) => setQuickRmUnit(e.target.value as WeightUnit)}
                  className="px-2.5 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                >
                  <option value="TON">TON</option>
                  <option value="KG">KG</option>
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={quickRmRate}
                    onChange={(e) => setQuickRmRate(Number(e.target.value))}
                    placeholder="Rate/TON"
                    className="w-20 px-2 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!quickRmName.trim()) return;
                      const created = addRawMaterial({
                        code: `RM-${String(state.rawMaterials.length + 1).padStart(3, '0')}`,
                        name: quickRmName.trim(),
                        category: quickRmCat,
                        preferredUnit: quickRmUnit,
                        openingStockKg: 0,
                        minStockKg: state.settings.defaultMinRawStockKg || 10000,
                        defaultRatePerTon: Number(quickRmRate) || 900,
                        status: 'Active',
                      });
                      setRawMaterialId(created.id);
                      setUnit(created.preferredUnit);
                      setPurchaseRate(
                        created.preferredUnit === 'TON' ? created.defaultRatePerTon : created.defaultRatePerTon / 1000
                      );
                      setRateUnit(created.preferredUnit === 'TON' ? 'Per TON' : 'Per KG');
                      setQuickRmName('');
                      setQuickRmOpen(false);
                    }}
                    className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Discount</label>
              <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Freight / Charges</label>
              <input type="number" min={0} value={freightCharges} onChange={(e) => setFreightCharges(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">GST Mode</label>
              <select value={gstMode} onChange={(e) => setGstMode(e.target.value as GstMode)} className="w-full px-2 py-2 text-xs border border-slate-200 rounded-xl">
                <option value="CGST_SGST">CGST + SGST</option>
                <option value="IGST">IGST</option>
                <option value="NONE">No GST</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tax %</label>
              <input type="number" min={0} max={28} disabled={gstMode === 'NONE'} value={gstMode === 'NONE' ? 0 : taxPercent} onChange={(e) => setTaxPercent(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
              <input type="date" value={paymentDueDate} onChange={(e) => setPaymentDueDate(e.target.value)} className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-xl" />
            </div>
            <div className="p-2.5 rounded-xl bg-[#111827] text-white">
              <p className="text-[10px] uppercase text-slate-400">Final Purchase Amt</p>
              <p className="text-base font-extrabold text-emerald-400 tabular-nums">{formatINR(finalTotal)}</p>
            </div>
          </div>

          {!editing && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-2xl bg-blue-50/50 border border-blue-100">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Initial Amount Paid (Optional)</label>
                <input type="number" min={0} step="0.01" value={initialAmountPaid || ''} onChange={(e) => setInitialAmountPaid(Number(e.target.value))} placeholder="0 (Unpaid)" className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl" />
              </div>
              <PaymentModeSelector
                value={initialPaymentMode}
                onChange={(mode) => setInitialPaymentMode(mode as PaymentMode)}
              />
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Reference</label>
                <input value={initialPaymentRef} onChange={(e) => setInitialPaymentRef(e.target.value)} placeholder="UTR / Ref No." className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl" />
              </div>
            </div>
          )}

          {/* Logistics */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Type</label>
              <select
                value={vehicleType}
                onChange={(e) => {
                  const vt = e.target.value as VehicleType;
                  setVehicleType(vt);
                  const match = state.vehicles.find((v) => v.type === vt);
                  setVehicleId(match?.id || '');
                  setVehicleNumber(match?.vehicleNumber || '');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="Own">Own Vehicle</option>
                <option value="Hired">Hired Vehicle</option>
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Registered Vehicle</label>
                <button
                  type="button"
                  onClick={() => {
                    setQuickVehType(vehicleType);
                    setQuickVehOwner(vehicleType === 'Own' ? state.settings.businessName : '');
                    setQuickVehOpen((v) => !v);
                  }}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  {quickVehOpen ? 'Close' : '+ Add Vehicle'}
                </button>
              </div>
              <select
                value={vehicleId}
                onChange={(e) => {
                  const id = e.target.value;
                  setVehicleId(id);
                  const veh = state.vehicles.find((v) => v.id === id);
                  if (veh) setVehicleNumber(veh.vehicleNumber);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="">-- Manual / None --</option>
                {state.vehicles
                  .filter((v) => v.type === vehicleType)
                  .map((v) => (
                    <option key={v.id} value={v.id}>{v.vehicleNumber} ({v.vehicleName})</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Number *</label>
              <input required value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())} placeholder="GJ-16-AV-4821" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Driver Name</label>
              <input value={driverName} onChange={(e) => setDriverName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>

          {quickVehOpen && (
            <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
              <p className="text-xs font-bold text-blue-900">Quick Add Vehicle</p>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                <input
                  value={quickVehName}
                  onChange={(e) => setQuickVehName(e.target.value)}
                  placeholder="Vehicle Name (e.g. Tata Hyva)"
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                />
                <input
                  value={quickVehNum}
                  onChange={(e) => setQuickVehNum(e.target.value.toUpperCase())}
                  placeholder="GJ-16-XX-0000"
                  className="px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl uppercase"
                />
                <select
                  value={quickVehType}
                  onChange={(e) => setQuickVehType(e.target.value as VehicleType)}
                  className="px-2.5 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                >
                  <option value="Own">Own</option>
                  <option value="Hired">Hired</option>
                </select>
                <div className="flex gap-1.5">
                  <input
                    value={quickVehOwner}
                    onChange={(e) => setQuickVehOwner(e.target.value)}
                    placeholder="Owner"
                    className="flex-1 min-w-0 px-2 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!quickVehName.trim() || !quickVehNum.trim()) return;
                      const created = addVehicle({
                        vehicleName: quickVehName.trim(),
                        vehicleNumber: quickVehNum.trim().toUpperCase(),
                        owner: quickVehOwner.trim() || state.settings.businessName,
                        type: quickVehType,
                        purchaseCost: 0,
                        additionalCost: 0,
                        status: 'Active',
                      });
                      setVehicleType(created.type);
                      setVehicleId(created.id);
                      setVehicleNumber(created.vehicleNumber);
                      setQuickVehName('');
                      setQuickVehNum('');
                      setQuickVehOpen(false);
                    }}
                    className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Quick Add Receiving Person Drawer */}
          {quickPersonOpen && (
            <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-2xl space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-blue-900">+ Quick Add Receiving Person / Party</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickPersonOpen(false);
                      setRecPersonModalOpen(true);
                    }}
                    className="text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    Open Full Form with GST/Company →
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickPersonOpen(false)}
                    className="text-xs text-slate-400 hover:text-slate-600 font-bold"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  value={quickPersonName}
                  onChange={(e) => setQuickPersonName(e.target.value)}
                  placeholder="Person / Party Name *"
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl font-medium"
                  autoFocus
                />
                <select
                  value={quickPersonType}
                  onChange={(e) => setQuickPersonType(e.target.value as PartyType)}
                  className="px-2.5 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                >
                  <option value="Customer">Customer</option>
                  <option value="Supplier">Supplier</option>
                  <option value="Both">Both (Supplier & Customer)</option>
                </select>
                <input
                  value={quickPersonPhone}
                  onChange={(e) => setQuickPersonPhone(e.target.value)}
                  placeholder="Phone / Mobile (Optional)"
                  className="px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  value={quickPersonAddress}
                  onChange={(e) => setQuickPersonAddress(e.target.value)}
                  placeholder="Initial Site Address (Attached to this person only)"
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                />
                <input
                  value={quickPersonCity}
                  onChange={(e) => setQuickPersonCity(e.target.value)}
                  placeholder="City (Default: Dahej)"
                  className="px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!quickPersonName.trim()) return;
                    const created = addParty({
                      partyName: quickPersonName.trim(),
                      type: quickPersonType,
                      companyId: null,
                      contactPerson: quickPersonName.trim(),
                      mobile: quickPersonPhone.trim(),
                      city: quickPersonCity.trim() || 'Dahej',
                      state: 'Gujarat',
                      pinCode: '',
                      status: 'Active',
                    });
                    if (quickPersonAddress.trim()) {
                      const newAddr = addAddress({
                        partyId: created.id,
                        addressName: 'Site Address',
                        fullAddress: quickPersonAddress.trim(),
                        city: quickPersonCity.trim() || 'Dahej',
                        state: 'Gujarat',
                        pinCode: '',
                        contactPerson: quickPersonName.trim(),
                        contactNumber: quickPersonPhone.trim() || '',
                        isDefault: true,
                      });
                      handleReceivingPartyChange(created.id);
                      setFactoryDeliveryAddress(formatAddrOption(newAddr));
                    } else {
                      handleReceivingPartyChange(created.id);
                    }
                    setQuickPersonName('');
                    setQuickPersonPhone('');
                    setQuickPersonAddress('');
                    setQuickPersonCity('Dahej');
                    setQuickPersonOpen(false);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl whitespace-nowrap"
                >
                  Save Person
                </button>
              </div>
            </div>
          )}

          {/* Quick Add Address Drawer */}
          {quickAddrOpen && (
            <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-2xl space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-emerald-900">
                  + Add New Address for {selectedReceivingParty ? selectedReceivingParty.partyName : 'Own Factory'}
                </p>
                <button
                  type="button"
                  onClick={() => setQuickAddrOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 font-bold"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  value={quickAddrName}
                  onChange={(e) => setQuickAddrName(e.target.value)}
                  placeholder="Address / Site Label (e.g. Site 2, Main Yard)"
                  className="px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl"
                  autoFocus
                />
                <input
                  value={quickAddrFull}
                  onChange={(e) => setQuickAddrFull(e.target.value)}
                  placeholder="Full Address / Plot / Street *"
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl"
                />
                <input
                  value={quickAddrCity}
                  onChange={(e) => setQuickAddrCity(e.target.value)}
                  placeholder="City (e.g. Dahej / Bharuch)"
                  className="px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  value={quickAddrContact}
                  onChange={(e) => setQuickAddrContact(e.target.value)}
                  placeholder="Contact Person (Optional)"
                  className="px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl"
                />
                <input
                  value={quickAddrPhone}
                  onChange={(e) => setQuickAddrPhone(e.target.value)}
                  placeholder="Contact Phone (Optional)"
                  className="px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl"
                />
                <input
                  value={quickAddrPin}
                  onChange={(e) => setQuickAddrPin(e.target.value)}
                  placeholder="Pincode (Optional)"
                  className="px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!quickAddrFull.trim()) return;
                    if (receivingPartyId && receivingPartyId !== '__FACTORY__') {
                      const newAddr = addAddress({
                        partyId: receivingPartyId,
                        addressName: quickAddrName.trim() || 'Site Address',
                        fullAddress: quickAddrFull.trim(),
                        city: quickAddrCity.trim() || 'Dahej',
                        state: 'Gujarat',
                        pinCode: quickAddrPin.trim() || '',
                        contactPerson: quickAddrContact.trim() || '',
                        contactNumber: quickAddrPhone.trim() || '',
                        isDefault: receivingPartyAddresses.length === 0,
                      });
                      const formatted = formatAddrOption(newAddr);
                      setFactoryDeliveryAddress(formatted);
                    } else {
                      // Own Factory
                      const newFactoryAddr = `${quickAddrName.trim() ? `${quickAddrName.trim()} — ` : ''}${quickAddrFull.trim()}, ${quickAddrCity.trim() || 'Dahej'}, Gujarat${quickAddrPin.trim() ? ` - ${quickAddrPin.trim()}` : ''}`;
                      setFactoryDeliveryAddress(newFactoryAddr);
                      updateSettings({
                        ...state.settings,
                        defaultFactoryAddress: newFactoryAddr,
                      });
                    }
                    setQuickAddrName('');
                    setQuickAddrFull('');
                    setQuickAddrPin('');
                    setQuickAddrContact('');
                    setQuickAddrPhone('');
                    setQuickAddrOpen(false);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl whitespace-nowrap"
                >
                  Save Address
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Challan Number (Optional)</label>
              <input value={challanNumber} onChange={(e) => setChallanNumber(e.target.value)} placeholder="Optional challan no." className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">
                  Receiving Person (Supplier / Customer)
                </label>
                <button
                  type="button"
                  onClick={() => setQuickPersonOpen((v) => !v)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  {quickPersonOpen ? 'Close' : '+ Add Person'}
                </button>
              </div>
              <select
                value={receivingPartyId}
                onChange={(e) => handleReceivingPartyChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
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
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">
                  Delivery Address {selectedReceivingParty ? `(${selectedReceivingParty.partyName})` : '(Own Factory)'}
                </label>
                <button
                  type="button"
                  onClick={() => setQuickAddrOpen((v) => !v)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  {quickAddrOpen ? 'Close' : '+ Add Address'}
                </button>
              </div>

              <select
                value={factoryDeliveryAddress}
                onChange={(e) => setFactoryDeliveryAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                {receivingPartyId === '__FACTORY__' ? (
                  <>
                    <option value={state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat'}>
                      Own Factory — {state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat'}
                    </option>
                    {factoryDeliveryAddress &&
                      factoryDeliveryAddress !== (state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat') && (
                        <option value={factoryDeliveryAddress}>{factoryDeliveryAddress}</option>
                      )}
                  </>
                ) : (
                  <>
                    {receivingPartyAddresses.length === 0 ? (
                      <option value="">
                        {selectedReceivingParty
                          ? `-- No address registered for ${selectedReceivingParty.partyName} (Click + Add Address) --`
                          : '-- Select or Add Address --'}
                      </option>
                    ) : (
                      receivingPartyAddresses.map((a) => {
                        const formatted = formatAddrOption(a);
                        return (
                          <option key={a.id} value={formatted}>
                            {formatted} {a.isDefault ? '(Default)' : ''}
                          </option>
                        );
                      })
                    )}
                    {factoryDeliveryAddress &&
                      !receivingPartyAddresses.some((a) => formatAddrOption(a) === factoryDeliveryAddress) && (
                        <option value={factoryDeliveryAddress}>{factoryDeliveryAddress}</option>
                      )}
                  </>
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
            <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl">
              {editing ? 'Update Inward & Bill' : 'Save Inward & Purchase Bill'}
            </button>
          </div>
        </form>
      </Modal>

      <PartyFormModal
        open={partyModalOpen}
        onClose={() => setPartyModalOpen(false)}
        defaultType="Supplier"
        onCreated={(p) => {
          if (p.type === 'Supplier' || p.type === 'Both') {
            setPartyId(p.id);
          }
        }}
      />

      <PartyFormModal
        open={recPersonModalOpen}
        onClose={() => setRecPersonModalOpen(false)}
        defaultType="Both"
        onCreated={(p) => {
          handleReceivingPartyChange(p.id);
        }}
      />
    </div>
  );
};
