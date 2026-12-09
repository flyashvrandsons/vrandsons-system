import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpFromLine, Plus, Pencil, Trash2, MapPin } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  GstMode,
  OutwardTransaction,
  PaymentMode,
  SalesRateUnit,
  VehicleType,
} from '../../types/erp';
import { getProductStock, getSalesInvoiceFinancials } from '../../utils/calculations';
import {
  addDaysISO,
  computeSalesSubtotal,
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

export const OutwardPage: React.FC = () => {
  const { state, addAddress, addProduct, addVehicle, createOutwardAndInvoice, updateOutwardAndInvoice, deleteOutwardAndInvoice, requestConfirm } =
    useERP();
  const [searchParams, setSearchParams] = useSearchParams();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OutwardTransaction | null>(null);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [quickVehOpen, setQuickVehOpen] = useState(false);
  const [quickVehName, setQuickVehName] = useState('');
  const [quickVehNum, setQuickVehNum] = useState('');
  const [quickVehType, setQuickVehType] = useState<VehicleType>('Own');
  const [quickVehOwner, setQuickVehOwner] = useState('');

  const [quickAddrOpen, setQuickAddrOpen] = useState(false);
  const [quickAddrName, setQuickAddrName] = useState('');
  const [quickAddrFull, setQuickAddrFull] = useState('');
  const [quickAddrCity, setQuickAddrCity] = useState('Dahej');
  const [quickAddrPin, setQuickAddrPin] = useState('');
  const [quickAddrContact, setQuickAddrContact] = useState('');
  const [quickAddrPhone, setQuickAddrPhone] = useState('');

  const [quickProdOpen, setQuickProdOpen] = useState(false);
  const [quickProdName, setQuickProdName] = useState('');
  const [quickProdCat, setQuickProdCat] = useState('Flyash Bricks');
  const [quickProdUnit, setQuickProdUnit] = useState('Bricks');
  const [quickProdRate, setQuickProdRate] = useState<number>(8);
  const [quickProdStock, setQuickProdStock] = useState<number>(5000);

  const customers = useMemo(
    () => state.parties.filter((p) => p.type === 'Customer' || p.type === 'Both'),
    [state.parties]
  );

  const [date, setDate] = useState(getTodayISO());
  const [partyId, setPartyId] = useState('');
  const [deliveryAddressId, setDeliveryAddressId] = useState<string>('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState<number>(0);
  const [sellingRate, setSellingRate] = useState<number>(0);
  const [rateUnit, setRateUnit] = useState<SalesRateUnit>('Per Brick');
  const [discount, setDiscount] = useState<number>(0);
  const [additionalCharges, setAdditionalCharges] = useState<number>(0);
  const [gstMode, setGstMode] = useState<GstMode>('CGST_SGST');
  const [taxPercent, setTaxPercent] = useState<number>(12);
  const [paymentDueDate, setPaymentDueDate] = useState(addDaysISO(getTodayISO(), 15));
  const [vehicleType, setVehicleType] = useState<VehicleType>('Own');
  const [vehicleId, setVehicleId] = useState<string>('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [challanNumber, setChallanNumber] = useState('');
  const [deliveryPerson, setDeliveryPerson] = useState('');
  const [remarks, setRemarks] = useState('');
  const [initialAmountReceived, setInitialAmountReceived] = useState<number>(0);
  const [initialPaymentMode, setInitialPaymentMode] = useState<PaymentMode>('Bank Transfer');
  const [initialPaymentRef, setInitialPaymentRef] = useState('');

  // Customer Address Dependency: strictly filter addresses belonging to selected partyId!
  const partyAddresses = useMemo(
    () => state.partyAddresses.filter((a) => a.partyId === partyId),
    [state.partyAddresses, partyId]
  );

  const handlePartyChange = (newPartyId: string) => {
    setPartyId(newPartyId);
    const addrs = state.partyAddresses.filter((a) => a.partyId === newPartyId);
    const def = addrs.find((a) => a.isDefault) || addrs[0];
    setDeliveryAddressId(def?.id || '');
    const cust = customers.find((c) => c.id === newPartyId);
    if (cust) setDeliveryPerson(cust.partyName);
  };

  const openNew = () => {
    setEditing(null);
    const today = getTodayISO();
    const firstCust = customers[0];
    const firstProd = state.products[0];
    const firstVeh = state.vehicles.find((v) => v.type === 'Own');
    setDate(today);
    if (firstCust) {
      handlePartyChange(firstCust.id);
    } else {
      setDeliveryPerson('');
    }
    setProductId(firstProd?.id || '');
    setQuantity(5000);
    setSellingRate(firstProd?.defaultSellingRate || 8);
    setRateUnit(firstProd?.defaultRateUnit || 'Per Brick');
    setDiscount(0);
    setAdditionalCharges(0);
    setGstMode(state.settings.gstEnabled ? state.settings.gstMode : 'NONE');
    setTaxPercent(state.settings.defaultTaxPercent || 12);
    setPaymentDueDate(addDaysISO(today, state.settings.defaultPaymentTermsDays || 15));
    setVehicleType(state.settings.defaultVehicleType || 'Own');
    setVehicleId(firstVeh?.id || '');
    setVehicleNumber(firstVeh?.vehicleNumber || '');
    setDriverName('');
    setChallanNumber('');
    setRemarks('');
    setInitialAmountReceived(0);
    setInitialPaymentMode('Bank Transfer');
    setInitialPaymentRef('');
    setModalOpen(true);
  };

  const openEdit = (out: OutwardTransaction) => {
    const inv = state.salesInvoices.find((i) => i.outwardTransactionId === out.id);
    setEditing(out);
    setDate(out.date);
    setPartyId(out.partyId);
    setDeliveryAddressId(out.deliveryAddressId || '');
    setProductId(out.productId);
    setQuantity(out.quantity);
    setSellingRate(out.sellingRate);
    setRateUnit(out.rateUnit);
    setDiscount(out.discount);
    setAdditionalCharges(out.additionalCharges);
    setGstMode(inv?.gstMode || 'CGST_SGST');
    setTaxPercent(out.taxPercent);
    setPaymentDueDate(out.paymentDueDate);
    setVehicleType(out.vehicleType);
    setVehicleId(out.vehicleId || '');
    setVehicleNumber(out.vehicleNumber);
    setDriverName(out.driverName);
    setChallanNumber(out.challanNumber);
    setDeliveryPerson(out.deliveryPerson);
    setRemarks(out.remarks || '');
    setInitialAmountReceived(0);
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
  const selectedAddress = partyAddresses.find((a) => a.id === deliveryAddressId);
  const selectedProduct = state.products.find((p) => p.id === productId);
  const productStock = productId ? getProductStock(state, productId) : null;
  const maxDispatchable =
    (productStock?.availableStock ?? 0) + (editing && editing.productId === productId ? editing.quantity : 0);

  const subtotal = computeSalesSubtotal(quantity || 0, sellingRate || 0, rateUnit);
  const taxable = Math.max(0, subtotal - (discount || 0) + (additionalCharges || 0));
  const taxAmt = gstMode === 'NONE' ? 0 : (taxable * (taxPercent || 0)) / 100;
  const finalTotal = Math.round((taxable + taxAmt) * 100) / 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      date,
      partyId,
      deliveryAddressId: deliveryAddressId || null,
      productId,
      quantity: Number(quantity),
      unit: selectedProduct?.unit || 'PCS',
      sellingRate: Number(sellingRate),
      rateUnit,
      discount: Number(discount) || 0,
      additionalCharges: Number(additionalCharges) || 0,
      taxPercent: Number(taxPercent) || 0,
      gstMode,
      paymentDueDate,
      vehicleType,
      vehicleId: vehicleId || null,
      vehicleNumber: vehicleNumber.trim(),
      driverName: driverName.trim(),
      challanNumber: challanNumber.trim(),
      deliveryPerson: deliveryPerson.trim(),
      remarks: remarks.trim() || undefined,
      initialAmountReceived: !editing ? Number(initialAmountReceived) || 0 : undefined,
      initialPaymentMode,
      initialPaymentRef: initialPaymentRef.trim() || undefined,
    };
    const ok = editing
      ? updateOutwardAndInvoice(editing.id, payload)
      : createOutwardAndInvoice(payload);
    if (ok) setModalOpen(false);
  };

  const rows = useMemo(() => {
    return state.outwardTransactions.map((out) => {
      const party = state.parties.find((p) => p.id === out.partyId);
      const company = state.companies.find((c) => c.id === out.companyId);
      const prod = state.products.find((p) => p.id === out.productId);
      const inv = state.salesInvoices.find((i) => i.outwardTransactionId === out.id);
      const fin = inv ? getSalesInvoiceFinancials(state, inv) : null;
      return {
        out,
        partyName: party?.partyName || 'Unknown',
        companyName: company?.name || 'Other / No Company',
        productName: prod?.name || 'Unknown',
        invoiceNumber: inv?.invoiceNumber || '-',
        pending: fin?.pendingAmount ?? out.finalAmount,
        status: fin?.status ?? 'Unpaid',
      };
    });
  }, [state]);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    {
      key: 'num',
      header: 'Outward / Invoice No.',
      sortValue: (r) => r.out.outwardNumber,
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-bold text-slate-900">{r.out.outwardNumber}</p>
          <p className="font-mono text-[11px] text-blue-600">{r.invoiceNumber}</p>
        </div>
      ),
    },
    { key: 'date', header: 'Date', sortValue: (r) => r.out.date, render: (r) => formatDate(r.out.date) },
    {
      key: 'cust',
      header: 'Customer & Company',
      sortValue: (r) => r.partyName,
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.partyName}</p>
          <p className="text-xs text-slate-500">{r.companyName}</p>
        </div>
      ),
    },
    {
      key: 'prod',
      header: 'Product & Qty',
      sortValue: (r) => r.productName,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.productName}</p>
          <p className="text-xs text-slate-500">
            {formatNumber(r.out.quantity)} {r.out.unit} @ {formatINR(r.out.sellingRate)} ({r.out.rateUnit})
          </p>
        </div>
      ),
    },
    {
      key: 'veh',
      header: 'Vehicle / Challan',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-700">{r.out.vehicleNumber || '—'}</p>
          <p className="text-slate-500">Challan: {r.out.challanNumber || '—'}</p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Invoice Total',
      align: 'right',
      sortValue: (r) => r.out.finalAmount,
      render: (r) => <span className="font-bold text-slate-900">{formatINR(r.out.finalAmount)}</span>,
    },
    {
      key: 'pending',
      header: 'Pending',
      align: 'right',
      sortValue: (r) => r.pending,
      render: (r) => (
        <span className={`font-semibold ${r.pending > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
          {formatINR(r.pending)}
        </span>
      ),
    },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => openEdit(r.out)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Outward & Sales Invoice',
                message: `Delete ${r.out.outwardNumber} and linked ${r.invoiceNumber}? Stock & customer receivable will be reversed.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteOutwardAndInvoice(r.out.id),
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
            <ArrowUpFromLine className="w-6 h-6 text-blue-600" />
            Finished Product Outward & Sales Entry
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Dispatches reduce finished brick stock, generate the linked Sales Invoice, and update Customer Receivable.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> Add Outward & Sales Invoice
        </button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.out.id}
        dateAccessor={(r) => r.out.date}
        searchPlaceholder="Search outward no, invoice no, customer, product, challan..."
        searchFilter={(r, q) =>
          r.out.outwardNumber.toLowerCase().includes(q) ||
          r.invoiceNumber.toLowerCase().includes(q) ||
          r.partyName.toLowerCase().includes(q) ||
          r.productName.toLowerCase().includes(q) ||
          r.out.challanNumber.toLowerCase().includes(q)
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Outward (${editing.outwardNumber})` : 'New Finished Brick Outward & Sales Invoice'}
        subtitle={`Financial Year: ${getFinancialYear(date)}`}
        maxWidth="4xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Dispatch Date *</label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Customer / Party *</label>
                <button
                  type="button"
                  onClick={() => setPartyModalOpen(true)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  + Add New Party
                </button>
              </div>
              <select required value={partyId} onChange={(e) => handlePartyChange(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="">-- Select Customer --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.partyName} ({c.type})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name (Auto)</label>
              <input readOnly value={selectedCompany ? selectedCompany.name : 'Other / No Company'} className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-600" />
            </div>
          </div>

          {/* Dependent Customer Delivery Address */}
          <div className="p-3.5 rounded-2xl bg-blue-50/40 border border-blue-100 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                Customer Delivery Address (Filtered strictly to {selectedParty?.partyName || 'Customer'})
              </label>
              {partyId && (
                <button
                  type="button"
                  onClick={() => setQuickAddrOpen((v) => !v)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  {quickAddrOpen ? 'Close' : '+ Add Address'}
                </button>
              )}
            </div>

            {quickAddrOpen && (
              <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-emerald-900">
                    + Add New Delivery Address for {selectedParty?.partyName}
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
                    placeholder="Site / Label (e.g. Site 2, Yard)"
                    className="px-3 py-1.5 text-xs bg-white border border-emerald-200 rounded-lg"
                    autoFocus
                  />
                  <input
                    value={quickAddrFull}
                    onChange={(e) => setQuickAddrFull(e.target.value)}
                    placeholder="Full Address / Plot / Street *"
                    className="sm:col-span-2 px-3 py-1.5 text-xs bg-white border border-emerald-200 rounded-lg"
                  />
                  <input
                    value={quickAddrCity}
                    onChange={(e) => setQuickAddrCity(e.target.value)}
                    placeholder="City"
                    className="px-3 py-1.5 text-xs bg-white border border-emerald-200 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    value={quickAddrContact}
                    onChange={(e) => setQuickAddrContact(e.target.value)}
                    placeholder="Contact Person (Optional)"
                    className="px-3 py-1.5 text-xs bg-white border border-emerald-200 rounded-lg"
                  />
                  <input
                    value={quickAddrPhone}
                    onChange={(e) => setQuickAddrPhone(e.target.value)}
                    placeholder="Phone (Optional)"
                    className="px-3 py-1.5 text-xs bg-white border border-emerald-200 rounded-lg"
                  />
                  <input
                    value={quickAddrPin}
                    onChange={(e) => setQuickAddrPin(e.target.value)}
                    placeholder="Pincode (Optional)"
                    className="px-3 py-1.5 text-xs bg-white border border-emerald-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!quickAddrFull.trim() || !partyId) return;
                      const newAddr = addAddress({
                        partyId,
                        addressName: quickAddrName.trim() || 'Site Address',
                        fullAddress: quickAddrFull.trim(),
                        city: quickAddrCity.trim() || selectedParty?.city || 'Dahej',
                        state: selectedParty?.state || 'Gujarat',
                        pinCode: quickAddrPin.trim() || selectedParty?.pinCode || '',
                        contactPerson: quickAddrContact.trim() || selectedParty?.contactPerson || '',
                        contactNumber: quickAddrPhone.trim() || selectedParty?.mobile || '',
                        isDefault: partyAddresses.length === 0,
                      });
                      setDeliveryAddressId(newAddr.id);
                      setQuickAddrName('');
                      setQuickAddrFull('');
                      setQuickAddrPin('');
                      setQuickAddrContact('');
                      setQuickAddrPhone('');
                      setQuickAddrOpen(false);
                    }}
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg whitespace-nowrap"
                  >
                    Save Address
                  </button>
                </div>
              </div>
            )}

            <select
              value={deliveryAddressId}
              onChange={(e) => setDeliveryAddressId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
            >
              {partyAddresses.length === 0 ? (
                <option value="">No registered addresses for this customer</option>
              ) : (
                partyAddresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.addressName} — {a.fullAddress}, {a.city} ({a.isDefault ? 'Default' : 'Site'})
                  </option>
                ))
              )}
            </select>
            {selectedAddress && (
              <p className="text-xs text-slate-600">
                Contact: <span className="font-semibold">{selectedAddress.contactPerson}</span> ({selectedAddress.contactNumber})
                {selectedAddress.deliveryInstructions ? ` • Note: ${selectedAddress.deliveryInstructions}` : ''}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Finished Product *</label>
                <button
                  type="button"
                  onClick={() => setQuickProdOpen((v) => !v)}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  {quickProdOpen ? 'Close Quick Add' : '+ Add New Product'}
                </button>
              </div>
              <select
                required
                value={productId}
                onChange={(e) => {
                  const id = e.target.value;
                  setProductId(id);
                  const prod = state.products.find((p) => p.id === id);
                  if (prod) {
                    setSellingRate(prod.defaultSellingRate);
                    setRateUnit(prod.defaultRateUnit);
                  }
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
              >
                <option value="">
                  {state.products.length === 0
                    ? '-- No Products (Click + Add New Product) --'
                    : '-- Select Product --'}
                </option>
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Quantity * (Max: {formatNumber(maxDispatchable)})
              </label>
              <input type="number" required min={1} max={maxDispatchable > 0 ? maxDispatchable : undefined} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-bold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Rate & Unit</label>
              <div className="flex gap-1">
                <input type="number" required min={0} step="0.01" value={sellingRate} onChange={(e) => setSellingRate(Number(e.target.value))} className="w-20 px-2 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold" />
                <select value={rateUnit} onChange={(e) => setRateUnit(e.target.value as SalesRateUnit)} className="flex-1 px-2 py-2 text-xs bg-white border border-slate-200 rounded-xl">
                  <option value="Per Brick">/Brick</option>
                  <option value="Per 1000 Bricks">/1000</option>
                  <option value="Per NOS">/NOS</option>
                  <option value="Per TON">/TON</option>
                  <option value="Per KG">/KG</option>
                </select>
              </div>
            </div>
          </div>

          {quickProdOpen && (
            <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-blue-900">+ Quick Add New Finished Product</p>
                <button
                  type="button"
                  onClick={() => setQuickProdOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 font-bold"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                <input
                  value={quickProdName}
                  onChange={(e) => setQuickProdName(e.target.value)}
                  placeholder="Product Name (e.g. Flyash Brick 9x4x3)"
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl font-medium"
                  autoFocus
                />
                <select
                  value={quickProdCat}
                  onChange={(e) => setQuickProdCat(e.target.value)}
                  className="px-2.5 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                >
                  {(state.settings.productCategories || ['Flyash Bricks', 'Paver Blocks', 'Solid Blocks', 'Other']).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={quickProdUnit}
                  onChange={(e) => setQuickProdUnit(e.target.value)}
                  className="px-2.5 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                >
                  {(state.settings.productUnits || ['Bricks', 'PCS', 'TON', 'NOS', 'KG']).map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={quickProdRate}
                    onChange={(e) => setQuickProdRate(Number(e.target.value))}
                    placeholder="Rate"
                    title="Default Selling Rate (₹)"
                    className="w-16 px-2 py-2 text-xs bg-white border border-blue-200 rounded-xl font-bold"
                  />
                  <input
                    type="number"
                    min={0}
                    value={quickProdStock}
                    onChange={(e) => setQuickProdStock(Number(e.target.value))}
                    placeholder="Stock"
                    title="Available / Opening Stock"
                    className="w-20 px-2 py-2 text-xs bg-white border border-blue-200 rounded-xl font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!quickProdName.trim()) return;
                      const code = `BRK-${String(state.products.length + 1).padStart(3, '0')}`;
                      const rUnit = (quickProdUnit === 'Bricks' ? 'Per Brick' : quickProdUnit === 'TON' ? 'Per TON' : quickProdUnit === 'KG' ? 'Per KG' : 'Per NOS') as SalesRateUnit;
                      const created = addProduct({
                        code,
                        name: quickProdName.trim(),
                        category: quickProdCat,
                        unit: quickProdUnit,
                        openingStock: Number(quickProdStock) || 0,
                        minStock: 0,
                        defaultSellingRate: Number(quickProdRate) || 0,
                        defaultRateUnit: rUnit,
                        status: 'Active',
                      });
                      setProductId(created.id);
                      setSellingRate(created.defaultSellingRate);
                      setRateUnit(created.defaultRateUnit);
                      setQuickProdName('');
                      setQuickProdStock(5000);
                      setQuickProdOpen(false);
                    }}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl whitespace-nowrap"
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Loading Cost</label>
              <input type="number" min={0} value={additionalCharges} onChange={(e) => setAdditionalCharges(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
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
              <p className="text-[10px] uppercase text-slate-400">Invoice Total</p>
              <p className="text-base font-extrabold text-blue-400 tabular-nums">{formatINR(finalTotal)}</p>
            </div>
          </div>

          {!editing && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-2xl bg-emerald-50/50 border border-emerald-100">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Initial Amount Received (Optional)</label>
                <input type="number" min={0} step="0.01" value={initialAmountReceived || ''} onChange={(e) => setInitialAmountReceived(Number(e.target.value))} placeholder="0 (Unpaid)" className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl" />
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
              <input required value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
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

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Challan Number (Optional)</label>
              <input value={challanNumber} onChange={(e) => setChallanNumber(e.target.value)} placeholder="Optional challan no." className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Delivery Person (Customer)</label>
              <select
                value={deliveryPerson}
                onChange={(e) => setDeliveryPerson(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="">-- Select Customer --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.partyName}>
                    {c.partyName} {c.contactPerson && c.contactPerson !== c.partyName ? `(${c.contactPerson})` : ''}
                  </option>
                ))}
                {deliveryPerson && !customers.some((c) => c.partyName === deliveryPerson) && (
                  <option value={deliveryPerson}>{deliveryPerson}</option>
                )}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
              <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl">
              {editing ? 'Update Outward & Invoice' : 'Save Outward & Sales Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      <PartyFormModal
        open={partyModalOpen}
        onClose={() => setPartyModalOpen(false)}
        defaultType="Customer"
        onCreated={(p) => {
          if (p.type === 'Customer' || p.type === 'Both') {
            setTimeout(() => handlePartyChange(p.id), 0);
          }
        }}
      />
    </div>
  );
};
