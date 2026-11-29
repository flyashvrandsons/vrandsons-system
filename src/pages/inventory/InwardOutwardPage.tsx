import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  Plus,
  Pencil,
  Trash2,
  Eye,
  MapPin,
  Truck,
  CheckCircle2,
  RotateCcw,
  FileCheck,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  GstMode,
  InwardTransaction,
  OutwardTransaction,
  PartyType,
  PaymentMode,
  PurchaseRateUnit,
  SalesRateUnit,
  VehicleType,
  WeightUnit,
} from '../../types/erp';
import {
  getStockMovementHistory,
  StockMovementRow,
  getProductStock,
} from '../../utils/calculations';
import {
  addDaysISO,
  computeSalesSubtotal,
  computePurchaseSubtotal,
  formatDate,
  formatINR,
  formatNumber,
  getTodayISO,
} from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { PartyFormModal } from '../../components/parties/PartyFormModal';
import { PaymentModeSelector } from '../../components/ui/PaymentModeSelector';
import { StockMovementDetailModal } from '../../components/inventory/StockMovementDetailModal';

export const InwardOutwardPage: React.FC = () => {
  const {
    state,
    addRawMaterial,
    addProduct,
    addVehicle,
    addParty,
    addAddress,
    updateSettings,
    createInwardAndPurchase,
    updateInwardAndPurchase,
    deleteInwardAndPurchase,
    createOutwardAndInvoice,
    updateOutwardAndInvoice,
    deleteOutwardAndInvoice,
    requestConfirm,
  } = useERP();

  const [searchParams, setSearchParams] = useSearchParams();

  // Navigation / Modal States
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'Inward' | 'Outward'>('Inward');
  const [editingInward, setEditingInward] = useState<InwardTransaction | null>(null);
  const [editingOutward, setEditingOutward] = useState<OutwardTransaction | null>(null);
  const [selectedDetailMovement, setSelectedDetailMovement] = useState<StockMovementRow | null>(null);

  React.useEffect(() => {
    const n = searchParams.get('new');
    if (n === 'inward' || n === '1') {
      openNewEntry('Inward');
      setSearchParams({}, { replace: true });
    } else if (n === 'outward') {
      openNewEntry('Outward');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams]);

  // Filters
  const [movementFilter, setMovementFilter] = useState<'All' | 'Raw Material Inward' | 'Finished Product Outward'>('All');
  const [itemTypeFilter, setItemTypeFilter] = useState<'All' | 'RawMaterial' | 'Product'>('All');

  // Quick Modals
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [partyModalType, setPartyModalType] = useState<PartyType>('Supplier');
  const [recPersonModalOpen, setRecPersonModalOpen] = useState(false);

  // Quick Inward Add drawers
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

  const [quickPersonOpen, setQuickPersonOpen] = useState(false);
  const [quickPersonName, setQuickPersonName] = useState('');
  const [quickPersonType, setQuickPersonType] = useState<PartyType>('Customer');
  const [quickPersonPhone, setQuickPersonPhone] = useState('');
  const [quickPersonAddress, setQuickPersonAddress] = useState('');
  const [quickPersonCity, setQuickPersonCity] = useState('Dahej');

  const [quickAddrOpen, setQuickAddrOpen] = useState(false);
  const [quickAddrName, setQuickAddrName] = useState('');
  const [quickAddrFull, setQuickAddrFull] = useState('');
  const [quickAddrCity, setQuickAddrCity] = useState('Dahej');
  const [quickAddrPin, setQuickAddrPin] = useState('');
  const [quickAddrContact, setQuickAddrContact] = useState('');
  const [quickAddrPhone, setQuickAddrPhone] = useState('');

  // Quick Outward Add drawers
  const [quickProdOpen, setQuickProdOpen] = useState(false);
  const [quickProdName, setQuickProdName] = useState('');
  const [quickProdCat, setQuickProdCat] = useState('Flyash Bricks');
  const [quickProdUnit, setQuickProdUnit] = useState('Bricks');
  const [quickProdRate, setQuickProdRate] = useState<number>(8);
  const [quickProdStock, setQuickProdStock] = useState<number>(5000);

  const [quickCustAddrOpen, setQuickCustAddrOpen] = useState(false);

  // ------------------ COMMON & INWARD FORM STATE ------------------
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
  const [inwInitialAmountPaid, setInwInitialAmountPaid] = useState<number>(0);
  const [inwInitialPaymentMode, setInwInitialPaymentMode] = useState<PaymentMode>('Bank Transfer');
  const [inwInitialPaymentRef, setInwInitialPaymentRef] = useState('');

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
  const [outInitialAmountReceived, setOutInitialAmountReceived] = useState<number>(0);
  const [outInitialPaymentMode, setOutInitialPaymentMode] = useState<PaymentMode>('Bank Transfer');
  const [outInitialPaymentRef, setOutInitialPaymentRef] = useState('');

  // Parties memo
  const suppliers = useMemo(
    () => state.parties.filter((p) => p.type === 'Supplier' || p.type === 'Both'),
    [state.parties]
  );
  const customers = useMemo(
    () => state.parties.filter((p) => p.type === 'Customer' || p.type === 'Both'),
    [state.parties]
  );

  const selectedInwSupplier = suppliers.find((p) => p.id === inwPartyId);
  const selectedInwCompany = state.companies.find((c) => c.id === selectedInwSupplier?.companyId);

  const selectedOutCustomer = customers.find((p) => p.id === outPartyId);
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

  const formatAddrOption = (a: { addressName: string; fullAddress: string; city: string; state: string; pinCode: string }) =>
    `${a.addressName} — ${a.fullAddress}, ${a.city}, ${a.state}${a.pinCode ? ` - ${a.pinCode}` : ''}`;

  const handleReceivingPartyChange = (id: string) => {
    setInwReceivingPartyId(id);
    if (id === '__FACTORY__' || !id) {
      setInwDeliveryPerson(state.settings.defaultDeliveryPerson || state.settings.businessName || 'Own Factory');
      setInwFactoryDeliveryAddress(state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat');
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

  // Calculations for Inward
  const inwSubtotal = computePurchaseSubtotal(Number(inwQuantity) || 0, inwUnit, Number(inwPurchaseRate) || 0, inwRateUnit);
  const inwBaseTaxable = Math.max(0, inwSubtotal - (Number(inwDiscount) || 0) + (Number(inwFreightCharges) || 0));
  const inwTaxAmount = inwGstMode === 'NONE' ? 0 : (inwBaseTaxable * (Number(inwTaxPercent) || 0)) / 100;
  const inwFinalTotal = inwBaseTaxable + inwTaxAmount;

  // Calculations for Outward
  const outSubtotal = computeSalesSubtotal(Number(outQuantity) || 0, Number(outSellingRate) || 0, outRateUnit);
  const outBaseTaxable = Math.max(0, outSubtotal - (Number(outDiscount) || 0) + (Number(outAdditionalCharges) || 0));
  const outTaxAmount = outGstMode === 'NONE' ? 0 : (outBaseTaxable * (Number(outTaxPercent) || 0)) / 100;
  const outFinalTotal = outBaseTaxable + outTaxAmount;

  const currentOutProductStock = getProductStock(state, outProductId);
  const maxDispatchable = editingOutward
    ? (currentOutProductStock?.availableStock ?? 0) + editingOutward.quantity
    : currentOutProductStock?.availableStock ?? 0;

  // ------------------ DRAFT PERSISTENCE & DEFAULTS ------------------
  const resetInwardToDefaults = () => {
    const today = getTodayISO();
    const defaultMat = state.rawMaterials[0];
    const defaultOwnVeh = state.vehicles.find((v) => v.type === 'Own');
    setInwDate(today);
    setInwPartyId(suppliers[0]?.id || '');
    setInwRawMaterialId(defaultMat?.id || '');
    setInwQuantity(10);
    setInwUnit(defaultMat?.preferredUnit || 'TON');
    setInwPurchaseRate(defaultMat?.defaultRatePerTon || 900);
    setInwRateUnit((defaultMat?.preferredUnit || 'TON') === 'KG' ? 'Per KG' : 'Per TON');
    setInwDiscount(0);
    setInwFreightCharges(0);
    setInwGstMode(state.settings.gstEnabled ? state.settings.gstMode : 'NONE');
    setInwTaxPercent(5);
    setInwPaymentDueDate(addDaysISO(today, state.settings.defaultPaymentTermsDays || 15));
    setInwVehicleType(state.settings.defaultVehicleType || 'Own');
    setInwVehicleId(defaultOwnVeh?.id || '');
    setInwVehicleNumber(defaultOwnVeh?.vehicleNumber || '');
    setInwDriverName('');
    setInwChallanNumber('');
    handleReceivingPartyChange('__FACTORY__');
    setInwRemarks('');
    setInwInitialAmountPaid(0);
    setInwInitialPaymentMode('Bank Transfer');
    setInwInitialPaymentRef('');
  };

  const resetOutwardToDefaults = () => {
    const today = getTodayISO();
    const defaultCust = customers[0];
    const defaultProd = state.products[0];
    const defaultOwnVeh = state.vehicles.find((v) => v.type === 'Own');
    setOutDate(today);
    setOutPartyId(defaultCust?.id || '');
    const addrs = defaultCust ? state.partyAddresses.filter((a) => a.partyId === defaultCust.id) : [];
    setOutDeliveryAddressId(addrs[0]?.id || '');
    setOutProductId(defaultProd?.id || '');
    setOutQuantity(1000);
    setOutSellingRate(defaultProd?.defaultSellingRate || 8);
    setOutRateUnit(defaultProd?.defaultRateUnit || 'Per Brick');
    setOutDiscount(0);
    setOutAdditionalCharges(0);
    setOutGstMode(state.settings.gstEnabled ? state.settings.gstMode : 'NONE');
    setOutTaxPercent(5);
    setOutDueDate(addDaysISO(today, state.settings.defaultPaymentTermsDays || 15));
    setOutVehicleType(state.settings.defaultVehicleType || 'Own');
    setOutVehicleId(defaultOwnVeh?.id || '');
    setOutVehicleNumber(defaultOwnVeh?.vehicleNumber || '');
    setOutDriverName('');
    setOutChallanNumber('');
    setOutDeliveryPerson(defaultCust?.contactPerson || defaultCust?.partyName || '');
    setOutRemarks('');
    setOutInitialAmountReceived(0);
    setOutInitialPaymentMode('Bank Transfer');
    setOutInitialPaymentRef('');
  };

  const loadInwardDraft = (): boolean => {
    try {
      const raw = localStorage.getItem('ankur_draft_inward_v1');
      if (raw) {
        const d = JSON.parse(raw);
        if (d.inwDate) setInwDate(d.inwDate);
        if (d.inwPartyId !== undefined) setInwPartyId(d.inwPartyId);
        if (d.inwRawMaterialId !== undefined) setInwRawMaterialId(d.inwRawMaterialId);
        if (d.inwQuantity !== undefined) setInwQuantity(Number(d.inwQuantity) || 0);
        if (d.inwUnit) setInwUnit(d.inwUnit);
        if (d.inwPurchaseRate !== undefined) setInwPurchaseRate(Number(d.inwPurchaseRate) || 0);
        if (d.inwRateUnit) setInwRateUnit(d.inwRateUnit);
        if (d.inwDiscount !== undefined) setInwDiscount(Number(d.inwDiscount) || 0);
        if (d.inwFreightCharges !== undefined) setInwFreightCharges(Number(d.inwFreightCharges) || 0);
        if (d.inwGstMode) setInwGstMode(d.inwGstMode);
        if (d.inwTaxPercent !== undefined) setInwTaxPercent(Number(d.inwTaxPercent) || 0);
        if (d.inwPaymentDueDate) setInwPaymentDueDate(d.inwPaymentDueDate);
        if (d.inwVehicleType) setInwVehicleType(d.inwVehicleType);
        if (d.inwVehicleId !== undefined) setInwVehicleId(d.inwVehicleId);
        if (d.inwVehicleNumber !== undefined) setInwVehicleNumber(d.inwVehicleNumber);
        if (d.inwDriverName !== undefined) setInwDriverName(d.inwDriverName);
        if (d.inwChallanNumber !== undefined) setInwChallanNumber(d.inwChallanNumber);
        if (d.inwReceivingPartyId !== undefined) setInwReceivingPartyId(d.inwReceivingPartyId);
        if (d.inwFactoryDeliveryAddress !== undefined) setInwFactoryDeliveryAddress(d.inwFactoryDeliveryAddress);
        if (d.inwDeliveryPerson !== undefined) setInwDeliveryPerson(d.inwDeliveryPerson);
        if (d.inwRemarks !== undefined) setInwRemarks(d.inwRemarks);
        if (d.inwInitialAmountPaid !== undefined) setInwInitialAmountPaid(Number(d.inwInitialAmountPaid) || 0);
        if (d.inwInitialPaymentMode) setInwInitialPaymentMode(d.inwInitialPaymentMode);
        if (d.inwInitialPaymentRef !== undefined) setInwInitialPaymentRef(d.inwInitialPaymentRef);
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  };

  const loadOutwardDraft = (): boolean => {
    try {
      const raw = localStorage.getItem('ankur_draft_outward_v1');
      if (raw) {
        const d = JSON.parse(raw);
        if (d.outDate) setOutDate(d.outDate);
        if (d.outPartyId !== undefined) setOutPartyId(d.outPartyId);
        if (d.outDeliveryAddressId !== undefined) setOutDeliveryAddressId(d.outDeliveryAddressId);
        if (d.outProductId !== undefined) setOutProductId(d.outProductId);
        if (d.outQuantity !== undefined) setOutQuantity(Number(d.outQuantity) || 0);
        if (d.outSellingRate !== undefined) setOutSellingRate(Number(d.outSellingRate) || 0);
        if (d.outRateUnit) setOutRateUnit(d.outRateUnit);
        if (d.outDiscount !== undefined) setOutDiscount(Number(d.outDiscount) || 0);
        if (d.outAdditionalCharges !== undefined) setOutAdditionalCharges(Number(d.outAdditionalCharges) || 0);
        if (d.outGstMode) setOutGstMode(d.outGstMode);
        if (d.outTaxPercent !== undefined) setOutTaxPercent(Number(d.outTaxPercent) || 0);
        if (d.outDueDate) setOutDueDate(d.outDueDate);
        if (d.outVehicleType) setOutVehicleType(d.outVehicleType);
        if (d.outVehicleId !== undefined) setOutVehicleId(d.outVehicleId);
        if (d.outVehicleNumber !== undefined) setOutVehicleNumber(d.outVehicleNumber);
        if (d.outDriverName !== undefined) setOutDriverName(d.outDriverName);
        if (d.outChallanNumber !== undefined) setOutChallanNumber(d.outChallanNumber);
        if (d.outDeliveryPerson !== undefined) setOutDeliveryPerson(d.outDeliveryPerson);
        if (d.outRemarks !== undefined) setOutRemarks(d.outRemarks);
        if (d.outInitialAmountReceived !== undefined) setOutInitialAmountReceived(Number(d.outInitialAmountReceived) || 0);
        if (d.outInitialPaymentMode) setOutInitialPaymentMode(d.outInitialPaymentMode);
        if (d.outInitialPaymentRef !== undefined) setOutInitialPaymentRef(d.outInitialPaymentRef);
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  };

  // Auto-save Inward draft to localStorage whenever fields change (only when not editing saved transaction)
  useEffect(() => {
    if (editingInward) return;
    const draft = {
      inwDate,
      inwPartyId,
      inwRawMaterialId,
      inwQuantity,
      inwUnit,
      inwPurchaseRate,
      inwRateUnit,
      inwDiscount,
      inwFreightCharges,
      inwGstMode,
      inwTaxPercent,
      inwPaymentDueDate,
      inwVehicleType,
      inwVehicleId,
      inwVehicleNumber,
      inwDriverName,
      inwChallanNumber,
      inwReceivingPartyId,
      inwFactoryDeliveryAddress,
      inwDeliveryPerson,
      inwRemarks,
      inwInitialAmountPaid,
      inwInitialPaymentMode,
      inwInitialPaymentRef,
    };
    try {
      localStorage.setItem('ankur_draft_inward_v1', JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [
    editingInward,
    inwDate,
    inwPartyId,
    inwRawMaterialId,
    inwQuantity,
    inwUnit,
    inwPurchaseRate,
    inwRateUnit,
    inwDiscount,
    inwFreightCharges,
    inwGstMode,
    inwTaxPercent,
    inwPaymentDueDate,
    inwVehicleType,
    inwVehicleId,
    inwVehicleNumber,
    inwDriverName,
    inwChallanNumber,
    inwReceivingPartyId,
    inwFactoryDeliveryAddress,
    inwDeliveryPerson,
    inwRemarks,
    inwInitialAmountPaid,
    inwInitialPaymentMode,
    inwInitialPaymentRef,
  ]);

  // Auto-save Outward draft to localStorage whenever fields change
  useEffect(() => {
    if (editingOutward) return;
    const draft = {
      outDate,
      outPartyId,
      outDeliveryAddressId,
      outProductId,
      outQuantity,
      outSellingRate,
      outRateUnit,
      outDiscount,
      outAdditionalCharges,
      outGstMode,
      outTaxPercent,
      outDueDate,
      outVehicleType,
      outVehicleId,
      outVehicleNumber,
      outDriverName,
      outChallanNumber,
      outDeliveryPerson,
      outRemarks,
      outInitialAmountReceived,
      outInitialPaymentMode,
      outInitialPaymentRef,
    };
    try {
      localStorage.setItem('ankur_draft_outward_v1', JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [
    editingOutward,
    outDate,
    outPartyId,
    outDeliveryAddressId,
    outProductId,
    outQuantity,
    outSellingRate,
    outRateUnit,
    outDiscount,
    outAdditionalCharges,
    outGstMode,
    outTaxPercent,
    outDueDate,
    outVehicleType,
    outVehicleId,
    outVehicleNumber,
    outDriverName,
    outChallanNumber,
    outDeliveryPerson,
    outRemarks,
    outInitialAmountReceived,
    outInitialPaymentMode,
    outInitialPaymentRef,
  ]);

  // Open New Form: preserves draft if present, otherwise defaults
  const openNewEntry = (type: 'Inward' | 'Outward') => {
    setActiveTab(type);
    setEditingInward(null);
    setEditingOutward(null);

    if (type === 'Inward') {
      const hasDraft = loadInwardDraft();
      if (!hasDraft && !inwPartyId) {
        resetInwardToDefaults();
      }
    } else {
      const hasDraft = loadOutwardDraft();
      if (!hasDraft && !outPartyId) {
        resetOutwardToDefaults();
      }
    }
    setModalOpen(true);
  };

  const openEditInward = (inw: InwardTransaction) => {
    setActiveTab('Inward');
    setEditingInward(inw);
    setEditingOutward(null);
    const bill = state.purchaseBills.find((b) => b.inwardTransactionId === inw.id);
    const matchedParty = state.parties.find((p) => p.partyName === inw.deliveryPerson);
    setInwDate(inw.date);
    setInwPartyId(inw.partyId);
    setInwRawMaterialId(inw.rawMaterialId);
    setInwQuantity(inw.quantity);
    setInwUnit(inw.unit);
    setInwPurchaseRate(inw.purchaseRate);
    setInwRateUnit(inw.rateUnit);
    setInwDiscount(inw.discount);
    setInwFreightCharges(inw.freightCharges);
    setInwGstMode(bill?.gstMode || 'CGST_SGST');
    setInwTaxPercent(inw.taxPercent);
    setInwPaymentDueDate(inw.paymentDueDate);
    setInwVehicleType(inw.vehicleType);
    setInwVehicleId(inw.vehicleId || '');
    setInwVehicleNumber(inw.vehicleNumber);
    setInwDriverName(inw.driverName);
    setInwChallanNumber(inw.challanNumber);
    setInwReceivingPartyId(matchedParty ? matchedParty.id : '__FACTORY__');
    setInwFactoryDeliveryAddress(inw.factoryDeliveryAddress);
    setInwDeliveryPerson(inw.deliveryPerson);
    setInwRemarks(inw.remarks || '');
    setInwInitialAmountPaid(0);
    setModalOpen(true);
  };

  const openEditOutward = (out: OutwardTransaction) => {
    setActiveTab('Outward');
    setEditingOutward(out);
    setEditingInward(null);
    const inv = state.salesInvoices.find((i) => i.outwardTransactionId === out.id);
    setOutDate(out.date);
    setOutPartyId(out.partyId);
    setOutDeliveryAddressId(out.deliveryAddressId || '');
    setOutProductId(out.productId);
    setOutQuantity(out.quantity);
    setOutSellingRate(out.sellingRate);
    setOutRateUnit(out.rateUnit);
    setOutDiscount(out.discount);
    setOutAdditionalCharges(out.additionalCharges);
    setOutGstMode(inv?.gstMode || 'CGST_SGST');
    setOutTaxPercent(out.taxPercent);
    setOutDueDate(inv?.dueDate || out.paymentDueDate);
    setOutVehicleType(out.vehicleType);
    setOutVehicleId(out.vehicleId || '');
    setOutVehicleNumber(out.vehicleNumber);
    setOutDriverName(out.driverName);
    setOutChallanNumber(out.challanNumber);
    setOutDeliveryPerson(out.deliveryPerson);
    setOutRemarks(out.remarks || '');
    setOutInitialAmountReceived(0);
    setModalOpen(true);
  };

  // Form Submissions
  const handleInwardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      date: inwDate,
      partyId: inwPartyId,
      rawMaterialId: inwRawMaterialId,
      quantity: Number(inwQuantity),
      unit: inwUnit,
      purchaseRate: Number(inwPurchaseRate),
      rateUnit: inwRateUnit,
      discount: Number(inwDiscount) || 0,
      freightCharges: Number(inwFreightCharges) || 0,
      taxPercent: Number(inwTaxPercent) || 0,
      gstMode: inwGstMode,
      paymentDueDate: inwPaymentDueDate,
      vehicleType: inwVehicleType,
      vehicleId: inwVehicleId || null,
      vehicleNumber: inwVehicleNumber.trim(),
      driverName: inwDriverName.trim(),
      challanNumber: inwChallanNumber.trim(),
      factoryDeliveryAddress: inwFactoryDeliveryAddress.trim(),
      deliveryPerson: inwDeliveryPerson.trim(),
      remarks: inwRemarks.trim() || undefined,
      initialAmountPaid: !editingInward ? Number(inwInitialAmountPaid) || 0 : undefined,
      initialPaymentMode: inwInitialPaymentMode,
      initialPaymentRef: inwInitialPaymentRef.trim() || undefined,
    };
    const ok = editingInward
      ? updateInwardAndPurchase(editingInward.id, payload)
      : createInwardAndPurchase(payload);
    if (ok) {
      if (!editingInward) {
        localStorage.removeItem('ankur_draft_inward_v1');
        resetInwardToDefaults();
      }
      setModalOpen(false);
    }
  };

  const handleOutwardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      date: outDate,
      partyId: outPartyId,
      deliveryAddressId: outDeliveryAddressId || null,
      productId: outProductId,
      quantity: Number(outQuantity),
      unit: state.products.find((p) => p.id === outProductId)?.unit || 'PCS',
      sellingRate: Number(outSellingRate),
      rateUnit: outRateUnit,
      discount: Number(outDiscount) || 0,
      additionalCharges: Number(outAdditionalCharges) || 0,
      taxPercent: Number(outTaxPercent) || 0,
      gstMode: outGstMode,
      paymentDueDate: outDueDate,
      vehicleType: outVehicleType,
      vehicleId: outVehicleId || null,
      vehicleNumber: outVehicleNumber.trim(),
      driverName: outDriverName.trim(),
      challanNumber: outChallanNumber.trim(),
      deliveryPerson: outDeliveryPerson.trim(),
      remarks: outRemarks.trim() || undefined,
      initialAmountReceived: !editingOutward ? Number(outInitialAmountReceived) || 0 : undefined,
      initialPaymentMode: outInitialPaymentMode,
      initialPaymentRef: outInitialPaymentRef.trim() || undefined,
    };
    const ok = editingOutward
      ? updateOutwardAndInvoice(editingOutward.id, payload)
      : createOutwardAndInvoice(payload);
    if (ok) {
      if (!editingOutward) {
        localStorage.removeItem('ankur_draft_outward_v1');
        resetOutwardToDefaults();
      }
      setModalOpen(false);
    }
  };

  // ------------------ REGISTER DATA TABLE ROWS ------------------
  // Compute movement history from state
  const movements = useMemo(() => {
    const all = getStockMovementHistory(state);
    // Filter to Inward & Outward
    return all.filter((m) => {
      if (movementFilter === 'All') {
        if (m.movementType !== 'Raw Material Inward' && m.movementType !== 'Finished Product Outward') {
          return false;
        }
      } else if (m.movementType !== movementFilter) {
        return false;
      }
      if (itemTypeFilter !== 'All' && m.itemType !== itemTypeFilter) {
        return false;
      }
      return true;
    });
  }, [state, movementFilter, itemTypeFilter]);

  // Exact columns matching user's screenshot
  const columns: Column<StockMovementRow>[] = [
    { key: 'date', header: 'DATE', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    {
      key: 'ref',
      header: 'REFERENCE NO.',
      sortValue: (r) => r.referenceNumber,
      render: (r) => (
        <span
          className={`font-mono text-xs font-bold ${
            r.movementType === 'Raw Material Inward' ? 'text-blue-700' : 'text-purple-700'
          }`}
        >
          {r.referenceNumber}
        </span>
      ),
    },
    {
      key: 'type',
      header: 'MOVEMENT TYPE',
      sortValue: (r) => r.movementType,
      render: (r) => (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
            r.movementType === 'Raw Material Inward'
              ? 'bg-blue-50 text-blue-700 border border-blue-200'
              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          }`}
        >
          {r.movementType === 'Raw Material Inward' ? (
            <ArrowDownToLine className="w-3 h-3" />
          ) : (
            <ArrowUpFromLine className="w-3 h-3" />
          )}
          {r.movementType}
        </span>
      ),
    },
    {
      key: 'item',
      header: 'ITEM',
      sortValue: (r) => r.itemName,
      render: (r) => (
        <div>
          <span className="font-semibold text-slate-900 block">{r.itemName}</span>
          <span className="text-[10px] text-slate-400 font-medium">
            {r.itemType === 'RawMaterial' ? 'Raw Material' : 'Finished Product'}
          </span>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'TXN QTY',
      align: 'right',
      render: (r) => (
        <span className="font-bold text-slate-900">
          {formatNumber(r.quantity, 2)} {r.unit}
        </span>
      ),
    },
    {
      key: 'prev',
      header: 'PREVIOUS STOCK',
      align: 'right',
      render: (r) => (
        <span className="text-slate-600 font-medium">
          {formatNumber(r.previousStock)} {r.itemType === 'RawMaterial' ? 'KG' : 'PCS'}
        </span>
      ),
    },
    {
      key: 'added',
      header: 'ADDED',
      align: 'right',
      render: (r) => (
        <span className="text-emerald-700 font-bold">
          {r.added > 0 ? `+${formatNumber(r.added)} ${r.itemType === 'RawMaterial' ? 'KG' : 'PCS'}` : '—'}
        </span>
      ),
    },
    {
      key: 'deducted',
      header: 'DEDUCTED',
      align: 'right',
      render: (r) => (
        <span className="text-rose-600 font-bold">
          {r.deducted > 0 ? `-${formatNumber(r.deducted)} ${r.itemType === 'RawMaterial' ? 'KG' : 'PCS'}` : '—'}
        </span>
      ),
    },
    {
      key: 'curr',
      header: 'CURRENT STOCK',
      align: 'right',
      render: (r) => (
        <span className="font-extrabold text-slate-900">
          {formatNumber(r.currentStock)} {r.itemType === 'RawMaterial' ? 'KG' : 'PCS'}
        </span>
      ),
    },
    {
      key: 'remarks',
      header: 'REMARKS',
      render: (r) => <span className="text-xs text-slate-500 line-clamp-1">{r.remarks || '—'}</span>,
    },
    {
      key: 'actions',
      header: 'ACTION',
      align: 'center',
      render: (r) => {
        const isIng = r.movementType === 'Raw Material Inward';
        const inwMatch = isIng
          ? state.inwardTransactions.find((t) => t.id === r.sourceId || t.inwardNumber === r.referenceNumber)
          : null;
        const outMatch = !isIng
          ? state.outwardTransactions.find((o) => o.id === r.sourceId || o.outwardNumber === r.referenceNumber)
          : null;

        return (
          <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setSelectedDetailMovement(r)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-all border border-blue-200/60"
              title="View Complete Details"
            >
              <Eye className="w-3.5 h-3.5" /> View
            </button>
            {inwMatch && (
              <>
                <button
                  type="button"
                  onClick={() => openEditInward(inwMatch)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition-all"
                  title="Edit Inward"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm({
                      title: 'Delete Inward Transaction',
                      message: `Are you sure you want to delete ${inwMatch.inwardNumber}? Stock and bill will be rolled back.`,
                      confirmLabel: 'Delete Inward',
                      danger: true,
                      onConfirm: () => deleteInwardAndPurchase(inwMatch.id),
                    })
                  }
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-all"
                  title="Delete Inward"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            {outMatch && (
              <>
                <button
                  type="button"
                  onClick={() => openEditOutward(outMatch)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition-all"
                  title="Edit Outward"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm({
                      title: 'Delete Outward Transaction',
                      message: `Are you sure you want to delete ${outMatch.outwardNumber}? Stock and invoice will be restored.`,
                      confirmLabel: 'Delete Outward',
                      danger: true,
                      onConfirm: () => deleteOutwardAndInvoice(outMatch.id),
                    })
                  }
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-all"
                  title="Delete Outward"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ArrowLeftRight className="w-6 h-6 text-blue-600" />
            Inward & Outward Register
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Merged audit register of raw material inward purchases and finished product outward dispatches with live running stock balance.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openNewEntry('Inward')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-sm"
          >
            <ArrowDownToLine className="w-4 h-4" /> + Inward Entry (Purchase)
          </button>
          <button
            type="button"
            onClick={() => openNewEntry('Outward')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm"
          >
            <ArrowUpFromLine className="w-4 h-4" /> + Outward Entry (Sales)
          </button>
        </div>
      </div>

      {/* Merged Data Table */}
      <DataTable
        data={movements}
        columns={columns}
        keyField={(r) => r.id}
        onRowClick={(r) => setSelectedDetailMovement(r)}
        dateAccessor={(r) => r.date}
        searchPlaceholder="Search reference no., item, challan, remarks..."
        searchFilter={(r, q) =>
          r.referenceNumber.toLowerCase().includes(q) ||
          r.itemName.toLowerCase().includes(q) ||
          r.remarks.toLowerCase().includes(q)
        }
        filters={
          <div className="flex items-center gap-2">
            <select
              value={movementFilter}
              onChange={(e) => setMovementFilter(e.target.value as any)}
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
            >
              <option value="All">All Inward & Outward</option>
              <option value="Raw Material Inward">Inward Only</option>
              <option value="Finished Product Outward">Outward Only</option>
            </select>

            <select
              value={itemTypeFilter}
              onChange={(e) => setItemTypeFilter(e.target.value as any)}
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
            >
              <option value="All">All Item Types</option>
              <option value="RawMaterial">Raw Materials (KG/TON)</option>
              <option value="Product">Finished Products (PCS/Bricks)</option>
            </select>
          </div>
        }
      />

      {/* Detail View Popup Modal */}
      <StockMovementDetailModal
        open={Boolean(selectedDetailMovement)}
        onClose={() => setSelectedDetailMovement(null)}
        movement={selectedDetailMovement}
      />

      {/* ----------------- MERGED INWARD & OUTWARD ENTRY MODAL ----------------- */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingInward
            ? `Edit Inward & Purchase: ${editingInward.inwardNumber}`
            : editingOutward
            ? `Edit Outward & Sales: ${editingOutward.outwardNumber}`
            : activeTab === 'Inward'
            ? 'New Raw Material Inward & Purchase'
            : 'New Finished Brick Outward & Sales Invoice'
        }
        subtitle="Complete commercial transaction, billing & logistics synchronization"
        maxWidth="5xl"
      >
        <div className="p-6 space-y-5 overflow-y-auto max-h-[80vh]">
          {/* Top Segmented Tab Switcher (Only visible when creating new entry) */}
          {!editingInward && !editingOutward && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-1.5 bg-slate-100 rounded-2xl border border-slate-200/80 max-w-xl mx-auto">
              <div className="flex items-center gap-1 w-full sm:flex-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('Inward')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl transition-all ${
                    activeTab === 'Inward'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowDownToLine className="w-4 h-4" /> Inward (Purchase / Receipt)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('Outward')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl transition-all ${
                    activeTab === 'Outward'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowUpFromLine className="w-4 h-4" /> Outward (Sales / Dispatch)
                </button>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50/90 border border-amber-200/80 text-[11px] font-semibold text-amber-800">
                <FileCheck className="w-3.5 h-3.5 text-amber-600" /> Draft Auto-Saved
              </div>
            </div>
          )}

          {/* ===================== INWARD FORM ===================== */}
          {activeTab === 'Inward' && (
            <form onSubmit={handleInwardSubmit} className="space-y-4">
              {/* Row 1: Date & Supplier */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Inward Date *</label>
                  <input
                    type="date"
                    required
                    value={inwDate}
                    onChange={(e) => setInwDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-600">Supplier / Party *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setPartyModalType('Supplier');
                        setPartyModalOpen(true);
                      }}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      + Add New Party
                    </button>
                  </div>
                  <select
                    required
                    value={inwPartyId}
                    onChange={(e) => setInwPartyId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  >
                    <option value="">-- Select Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.partyName} ({s.type})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name (Auto)</label>
                  <input
                    readOnly
                    value={selectedInwCompany ? selectedInwCompany.name : 'Other / No Company'}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-600"
                  />
                </div>
              </div>

              {/* Row 2: Material & Rate */}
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
                    value={inwRawMaterialId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setInwRawMaterialId(id);
                      const mat = state.rawMaterials.find((m) => m.id === id);
                      if (mat) {
                        setInwUnit(mat.preferredUnit);
                        setInwPurchaseRate(mat.preferredUnit === 'TON' ? mat.defaultRatePerTon : mat.defaultRatePerTon / 1000);
                        setInwRateUnit(mat.preferredUnit === 'TON' ? 'Per TON' : 'Per KG');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                  >
                    <option value="">
                      {state.rawMaterials.length === 0
                        ? '-- No Raw Materials (Click + Add New Material) --'
                        : '-- Select Raw Material --'}
                    </option>
                    {state.rawMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity *</label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={inwQuantity || ''}
                    onChange={(e) => setInwQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Unit *</label>
                  <select
                    value={inwUnit}
                    onChange={(e) => {
                      const u = e.target.value as WeightUnit;
                      setInwUnit(u);
                      setInwRateUnit(u === 'TON' ? 'Per TON' : 'Per KG');
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="TON">TON</option>
                    <option value="KG">KG</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Rate (₹ / {inwUnit}) *</label>
                  <div className="relative">
                    <input
                      type="number"
                      required
                      min={0}
                      step="0.01"
                      value={inwPurchaseRate || ''}
                      onChange={(e) => setInwPurchaseRate(Number(e.target.value))}
                      className="w-full pl-3 pr-14 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                      /{inwUnit}
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick Add Raw Material Drawer */}
              {quickRmOpen && (
                <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                  <p className="text-xs font-bold text-blue-900">+ Quick Add New Raw Material</p>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    <input
                      value={quickRmName}
                      onChange={(e) => setQuickRmName(e.target.value)}
                      placeholder="Material Name (e.g. Red Clay)"
                      className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl font-medium"
                      autoFocus
                    />
                    <select
                      value={quickRmCat}
                      onChange={(e) => setQuickRmCat(e.target.value)}
                      className="px-2.5 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                    >
                      {(state.settings.materialCategories || ['Flyash', 'Cement', 'Sand', 'Chemical', 'Other']).map((c) => (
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
                        className="w-20 px-2 py-2 text-xs bg-white border border-blue-200 rounded-xl font-bold"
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
                            defaultRatePerTon: quickRmUnit === 'TON' ? quickRmRate : quickRmRate * 1000,
                            status: 'Active',
                          });
                          setInwRawMaterialId(created.id);
                          setInwUnit(created.preferredUnit);
                          setInwPurchaseRate(created.preferredUnit === 'TON' ? created.defaultRatePerTon : created.defaultRatePerTon / 1000);
                          setInwRateUnit(created.preferredUnit === 'TON' ? 'Per TON' : 'Per KG');
                          setQuickRmName('');
                          setQuickRmOpen(false);
                        }}
                        className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl whitespace-nowrap"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Row 3: Discounts, Tax, Freight & Final Total */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Discount</label>
                  <input
                    type="number"
                    min={0}
                    value={inwDiscount}
                    onChange={(e) => setInwDiscount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Freight / Charges</label>
                  <input
                    type="number"
                    min={0}
                    value={inwFreightCharges}
                    onChange={(e) => setInwFreightCharges(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">GST Mode</label>
                  <select
                    value={inwGstMode}
                    onChange={(e) => setInwGstMode(e.target.value as GstMode)}
                    className="w-full px-2 py-2 text-xs border border-slate-200 rounded-xl"
                  >
                    <option value="CGST_SGST">CGST + SGST</option>
                    <option value="IGST">IGST</option>
                    <option value="NONE">No GST</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tax %</label>
                  <input
                    type="number"
                    disabled={inwGstMode === 'NONE'}
                    value={inwGstMode === 'NONE' ? 0 : inwTaxPercent}
                    onChange={(e) => setInwTaxPercent(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={inwPaymentDueDate}
                    onChange={(e) => setInwPaymentDueDate(e.target.value)}
                    className="w-full px-2 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 text-white flex flex-col justify-center">
                  <p className="text-[10px] uppercase text-slate-400">Final Purchase Amt</p>
                  <p className="text-base font-extrabold text-emerald-400 tabular-nums">{formatINR(inwFinalTotal)}</p>
                </div>
              </div>

              {/* Initial Settlement */}
              {!editingInward && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-2xl bg-blue-50/50 border border-blue-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Initial Amount Paid (Optional)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={inwInitialAmountPaid || ''}
                      onChange={(e) => setInwInitialAmountPaid(Number(e.target.value))}
                      placeholder="0 (Unpaid)"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                    />
                  </div>
                  <PaymentModeSelector
                    value={inwInitialPaymentMode}
                    onChange={(mode) => setInwInitialPaymentMode(mode as PaymentMode)}
                  />
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Reference</label>
                    <input
                      value={inwInitialPaymentRef}
                      onChange={(e) => setInwInitialPaymentRef(e.target.value)}
                      placeholder="UTR / Ref No."
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
              )}

              {/* Logistics & Vehicle */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Type</label>
                  <select
                    value={inwVehicleType}
                    onChange={(e) => {
                      const vt = e.target.value as VehicleType;
                      setInwVehicleType(vt);
                      const match = state.vehicles.find((v) => v.type === vt);
                      setInwVehicleId(match?.id || '');
                      setInwVehicleNumber(match?.vehicleNumber || '');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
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
                      onClick={() => setQuickVehOpen((v) => !v)}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      {quickVehOpen ? 'Close' : '+ Add Vehicle'}
                    </button>
                  </div>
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
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="">-- Manual / None --</option>
                    {state.vehicles
                      .filter((v) => v.type === inwVehicleType)
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.vehicleName} ({v.vehicleNumber})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Number *</label>
                  <input
                    required
                    value={inwVehicleNumber}
                    onChange={(e) => setInwVehicleNumber(e.target.value.toUpperCase())}
                    placeholder="GJ-16-XX-0000"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Driver Name</label>
                  <input
                    value={inwDriverName}
                    onChange={(e) => setInwDriverName(e.target.value)}
                    placeholder="Driver name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {/* Quick Add Vehicle Drawer */}
              {quickVehOpen && (
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2">
                  <p className="text-xs font-bold text-blue-900">+ Quick Add Vehicle</p>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      value={quickVehName}
                      onChange={(e) => setQuickVehName(e.target.value)}
                      placeholder="Vehicle Name (e.g. Tipper 1)"
                      className="px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl"
                      autoFocus
                    />
                    <input
                      value={quickVehNum}
                      onChange={(e) => setQuickVehNum(e.target.value.toUpperCase())}
                      placeholder="GJ-16-XX-0000"
                      className="px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl uppercase font-mono"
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
                        placeholder="Owner Name"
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
                          setInwVehicleType(created.type);
                          setInwVehicleId(created.id);
                          setInwVehicleNumber(created.vehicleNumber);
                          setQuickVehName('');
                          setQuickVehNum('');
                          setQuickVehOpen(false);
                        }}
                        className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl whitespace-nowrap"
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
                    <button
                      type="button"
                      onClick={() => setQuickPersonOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-600 font-bold"
                    >
                      ✕
                    </button>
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
                          setInwFactoryDeliveryAddress(formatAddrOption(newAddr));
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

              {/* Quick Add Inward Address Drawer */}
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
                        if (inwReceivingPartyId && inwReceivingPartyId !== '__FACTORY__') {
                          const newAddr = addAddress({
                            partyId: inwReceivingPartyId,
                            addressName: quickAddrName.trim() || 'Site Address',
                            fullAddress: quickAddrFull.trim(),
                            city: quickAddrCity.trim() || 'Dahej',
                            state: 'Gujarat',
                            pinCode: quickAddrPin.trim() || '',
                            contactPerson: quickAddrContact.trim() || '',
                            contactNumber: quickAddrPhone.trim() || '',
                            isDefault: inwReceivingPartyAddresses.length === 0,
                          });
                          const formatted = formatAddrOption(newAddr);
                          setInwFactoryDeliveryAddress(formatted);
                        } else {
                          const newFactoryAddr = `${quickAddrName.trim() ? `${quickAddrName.trim()} — ` : ''}${quickAddrFull.trim()}, ${quickAddrCity.trim() || 'Dahej'}, Gujarat${quickAddrPin.trim() ? ` - ${quickAddrPin.trim()}` : ''}`;
                          setInwFactoryDeliveryAddress(newFactoryAddr);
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

              {/* Challan, Receiving Person & Delivery Address */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Challan Number (Optional)</label>
                  <input
                    value={inwChallanNumber}
                    onChange={(e) => setInwChallanNumber(e.target.value)}
                    placeholder="Optional challan no."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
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
                    value={inwReceivingPartyId}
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
                    value={inwFactoryDeliveryAddress}
                    onChange={(e) => setInwFactoryDeliveryAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    {inwReceivingPartyId === '__FACTORY__' ? (
                      <>
                        <option value={state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat'}>
                          Own Factory — {state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat'}
                        </option>
                        {inwFactoryDeliveryAddress &&
                          inwFactoryDeliveryAddress !== (state.settings.defaultFactoryAddress || 'Kiln Yard Gate 1, Plot 42, GIDC Dahej, Bharuch, Gujarat') && (
                            <option value={inwFactoryDeliveryAddress}>{inwFactoryDeliveryAddress}</option>
                          )}
                      </>
                    ) : (
                      <>
                        {inwReceivingPartyAddresses.length === 0 ? (
                          <option value="">
                            {selectedReceivingParty
                              ? `-- No address registered for ${selectedReceivingParty.partyName} (Click + Add Address) --`
                              : '-- Select or Add Address --'}
                          </option>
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
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                <input
                  value={inwRemarks}
                  onChange={(e) => setInwRemarks(e.target.value)}
                  placeholder="Optional remarks or notes"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                {!editingInward ? (
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem('ankur_draft_inward_v1');
                      resetInwardToDefaults();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors border border-rose-200"
                    title="Clear current draft fields and reset to defaults"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Clear Draft
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-xl font-medium transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors"
                  >
                    {editingInward ? 'Update Inward & Bill' : 'Save Inward & Purchase Bill'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* ===================== OUTWARD FORM ===================== */}
          {activeTab === 'Outward' && (
            <form onSubmit={handleOutwardSubmit} className="space-y-4">
              {/* Row 1: Date & Customer */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Dispatch Date *</label>
                  <input
                    type="date"
                    required
                    value={outDate}
                    onChange={(e) => setOutDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-600">Customer / Party *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setPartyModalType('Customer');
                        setPartyModalOpen(true);
                      }}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      + Add New Party
                    </button>
                  </div>
                  <select
                    required
                    value={outPartyId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setOutPartyId(id);
                      const addrs = state.partyAddresses.filter((a) => a.partyId === id);
                      setOutDeliveryAddressId(addrs[0]?.id || '');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  >
                    <option value="">-- Select Customer --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.partyName} ({c.type})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name (Auto)</label>
                  <input
                    readOnly
                    value={selectedOutCompany ? selectedOutCompany.name : 'Other / No Company'}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-600"
                  />
                </div>
              </div>

              {/* Dependent Customer Delivery Address */}
              <div className="p-3.5 rounded-2xl bg-blue-50/40 border border-blue-100 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    Customer Delivery Address (Filtered strictly to {selectedOutCustomer?.partyName || 'Customer'})
                  </label>
                  {outPartyId && (
                    <button
                      type="button"
                      onClick={() => setQuickCustAddrOpen((v) => !v)}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      {quickCustAddrOpen ? 'Close' : '+ Add Address'}
                    </button>
                  )}
                </div>

                {quickCustAddrOpen && (
                  <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-emerald-900">
                        + Add New Delivery Address for {selectedOutCustomer?.partyName}
                      </p>
                      <button
                        type="button"
                        onClick={() => setQuickCustAddrOpen(false)}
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
                          if (!quickAddrFull.trim() || !outPartyId) return;
                          const newAddr = addAddress({
                            partyId: outPartyId,
                            addressName: quickAddrName.trim() || 'Site Address',
                            fullAddress: quickAddrFull.trim(),
                            city: quickAddrCity.trim() || selectedOutCustomer?.city || 'Dahej',
                            state: selectedOutCustomer?.state || 'Gujarat',
                            pinCode: quickAddrPin.trim() || selectedOutCustomer?.pinCode || '',
                            contactPerson: quickAddrContact.trim() || selectedOutCustomer?.contactPerson || '',
                            contactNumber: quickAddrPhone.trim() || selectedOutCustomer?.mobile || '',
                            isDefault: outCustomerAddresses.length === 0,
                          });
                          setOutDeliveryAddressId(newAddr.id);
                          setQuickAddrName('');
                          setQuickAddrFull('');
                          setQuickAddrPin('');
                          setQuickAddrContact('');
                          setQuickAddrPhone('');
                          setQuickCustAddrOpen(false);
                        }}
                        className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg whitespace-nowrap"
                      >
                        Save Address
                      </button>
                    </div>
                  </div>
                )}

                <select
                  value={outDeliveryAddressId}
                  onChange={(e) => setOutDeliveryAddressId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                >
                  {outCustomerAddresses.length === 0 ? (
                    <option value="">No registered addresses for this customer (Click + Add Address)</option>
                  ) : (
                    outCustomerAddresses.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.addressName} — {a.fullAddress}, {a.city} ({a.isDefault ? 'Default' : 'Site'})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Row 2: Product & Quantity */}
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
                  <input
                    type="number"
                    required
                    min={1}
                    max={maxDispatchable > 0 ? maxDispatchable : undefined}
                    value={outQuantity || ''}
                    onChange={(e) => setOutQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Rate & Unit</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      required
                      min={0}
                      step="0.01"
                      value={outSellingRate || ''}
                      onChange={(e) => setOutSellingRate(Number(e.target.value))}
                      className="w-20 px-2 py-2 text-sm bg-white border border-slate-200 rounded-xl font-semibold"
                    />
                    <select
                      value={outRateUnit}
                      onChange={(e) => setOutRateUnit(e.target.value as SalesRateUnit)}
                      className="flex-1 px-2 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                    >
                      <option value="Per Brick">/Brick</option>
                      <option value="Per 1000 Bricks">/1000</option>
                      <option value="Per NOS">/NOS</option>
                      <option value="Per TON">/TON</option>
                      <option value="Per KG">/KG</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Quick Add Product Drawer */}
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
                          setOutProductId(created.id);
                          setOutSellingRate(created.defaultSellingRate);
                          setOutRateUnit(created.defaultRateUnit);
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

              {/* Row 3: Discounts, Taxes, Loading & Total */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Discount</label>
                  <input
                    type="number"
                    min={0}
                    value={outDiscount}
                    onChange={(e) => setOutDiscount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Loading Cost</label>
                  <input
                    type="number"
                    min={0}
                    value={outAdditionalCharges}
                    onChange={(e) => setOutAdditionalCharges(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">GST Mode</label>
                  <select
                    value={outGstMode}
                    onChange={(e) => setOutGstMode(e.target.value as GstMode)}
                    className="w-full px-2 py-2 text-xs border border-slate-200 rounded-xl"
                  >
                    <option value="CGST_SGST">CGST + SGST</option>
                    <option value="IGST">IGST</option>
                    <option value="NONE">No GST</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tax %</label>
                  <input
                    type="number"
                    disabled={outGstMode === 'NONE'}
                    value={outGstMode === 'NONE' ? 0 : outTaxPercent}
                    onChange={(e) => setOutTaxPercent(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={outDueDate}
                    onChange={(e) => setOutDueDate(e.target.value)}
                    className="w-full px-2 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 text-white flex flex-col justify-center">
                  <p className="text-[10px] uppercase text-slate-400">Invoice Total</p>
                  <p className="text-base font-extrabold text-blue-400 tabular-nums">{formatINR(outFinalTotal)}</p>
                </div>
              </div>

              {/* Initial Amount Received */}
              {!editingOutward && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-2xl bg-emerald-50/50 border border-emerald-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Initial Amount Received (Optional)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={outInitialAmountReceived || ''}
                      onChange={(e) => setOutInitialAmountReceived(Number(e.target.value))}
                      placeholder="0 (Unpaid)"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                    />
                  </div>
                  <PaymentModeSelector
                    value={outInitialPaymentMode}
                    onChange={(mode) => setOutInitialPaymentMode(mode as PaymentMode)}
                  />
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Reference</label>
                    <input
                      value={outInitialPaymentRef}
                      onChange={(e) => setOutInitialPaymentRef(e.target.value)}
                      placeholder="UTR / Ref No."
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
              )}

              {/* Logistics & Vehicle */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Type</label>
                  <select
                    value={outVehicleType}
                    onChange={(e) => {
                      const vt = e.target.value as VehicleType;
                      setOutVehicleType(vt);
                      const match = state.vehicles.find((v) => v.type === vt);
                      setOutVehicleId(match?.id || '');
                      setOutVehicleNumber(match?.vehicleNumber || '');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="Own">Own Vehicle</option>
                    <option value="Hired">Hired Vehicle</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Registered Vehicle</label>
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
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="">-- Manual / None --</option>
                    {state.vehicles
                      .filter((v) => v.type === outVehicleType)
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.vehicleName} ({v.vehicleNumber})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Number *</label>
                  <input
                    required
                    value={outVehicleNumber}
                    onChange={(e) => setOutVehicleNumber(e.target.value.toUpperCase())}
                    placeholder="GJ-16-XX-0000"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Driver Name</label>
                  <input
                    value={outDriverName}
                    onChange={(e) => setOutDriverName(e.target.value)}
                    placeholder="Driver name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {/* Challan & Delivery Person */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Challan Number (Optional)</label>
                  <input
                    value={outChallanNumber}
                    onChange={(e) => setOutChallanNumber(e.target.value)}
                    placeholder="Optional challan no."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Delivery Person (Customer)</label>
                  <input
                    value={outDeliveryPerson}
                    onChange={(e) => setOutDeliveryPerson(e.target.value)}
                    placeholder="Site supervisor / Contact"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                  <input
                    value={outRemarks}
                    onChange={(e) => setOutRemarks(e.target.value)}
                    placeholder="Delivery instructions / notes"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                {!editingOutward ? (
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem('ankur_draft_outward_v1');
                      resetOutwardToDefaults();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors border border-rose-200"
                    title="Clear current draft fields and reset to defaults"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Clear Draft
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-xl font-medium transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
                  >
                    {editingOutward ? 'Update Outward & Invoice' : 'Save Outward & Sales Invoice'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </Modal>

      {/* Global Party Form Modal */}
      <PartyFormModal
        open={partyModalOpen}
        onClose={() => setPartyModalOpen(false)}
        defaultType={partyModalType}
        onCreated={(p) => {
          if (activeTab === 'Inward') {
            setInwPartyId(p.id);
          } else {
            setOutPartyId(p.id);
          }
        }}
      />
    </div>
  );
};
