import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  AdjustmentNote,
  BusinessSettings,
  Company,
  CustomerPayment,
  ERPState,
  GstMode,
  InwardTransaction,
  OutwardTransaction,
  Party,
  PartyAddress,
  PaymentMode,
  Product,
  ProductionTransaction,
  PurchaseBill,
  PurchaseRateUnit,
  RawMaterial,
  SalesInvoice,
  SalesRateUnit,
  StockAdjustment,
  SupplierPayment,
  ToastMessage,
  TripVoucher,
  Vehicle,
  VehicleExpense,
  VehicleType,
  WeightUnit,
} from '../types/erp';
import { createDemoERPState, createEmptyERPState } from '../data/demoData';
import {
  generateId,
  getFinancialYear,
  getTodayISO,
  nextDocNumber,
  toKg,
  computePurchaseSubtotal,
  computeSalesSubtotal,
} from '../utils/format';
import {
  getProductStock,
  getPurchaseBillFinancials,
  getRawMaterialStock,
  getSalesInvoiceFinancials,
  round2,
} from '../utils/calculations';
import {
  loadERPStateFromSupabase,
  upsertCompanyInSupabase,
  upsertPartyInSupabase,
  upsertPartyAddressInSupabase,
  upsertRawMaterialInSupabase,
  upsertProductInSupabase,
  upsertVehicleInSupabase,
  upsertInwardAndBillInSupabase,
  upsertProductionInSupabase,
  upsertOutwardAndInvoiceInSupabase,
  upsertCustomerPaymentInSupabase,
  upsertSupplierPaymentInSupabase,
  upsertVehicleExpenseInSupabase,
  upsertAdjustmentInSupabase,
  upsertSettingsInSupabase,
  deleteRecordFromSupabase,
} from '../services/supabaseService';
import { isSupabaseConfigured } from '../lib/supabase';

const STORAGE_KEY = 'ankur_brick_erp_clean_v1';

export interface InwardFormPayload {
  date: string;
  partyId: string;
  rawMaterialId: string;
  quantity: number;
  unit: WeightUnit;
  purchaseRate: number;
  rateUnit: PurchaseRateUnit;
  discount: number;
  freightCharges: number;
  taxPercent: number;
  gstMode: GstMode;
  paymentDueDate: string;
  vehicleType: VehicleType;
  vehicleId: string | null;
  vehicleNumber: string;
  driverName: string;
  challanNumber: string;
  factoryDeliveryAddress: string;
  deliveryPerson: string;
  tripNo?: number;
  bookNo?: string;
  inwardSlipNo?: string;
  loadingCharges?: number;
  remarks?: string;
  // Optional initial payment on creation
  initialAmountPaid?: number;
  initialPaymentMode?: PaymentMode;
  initialPaymentRef?: string;
}

export interface ProductionFormPayload {
  date: string;
  batchNumber: string;
  rawMaterialId?: string;
  rawMaterialConsumed?: number;
  consumptionUnit?: WeightUnit;
  productId: string;
  totalManufactured: number;
  damagedRejected: number;
  remarks?: string;
}

export interface OutwardFormPayload {
  date: string;
  partyId: string;
  deliveryAddressId: string | null;
  productId: string;
  quantity: number;
  unit: string;
  sellingRate: number;
  rateUnit: SalesRateUnit;
  discount: number;
  additionalCharges: number;
  taxPercent: number;
  gstMode: GstMode;
  paymentDueDate: string;
  vehicleType: VehicleType;
  vehicleId: string | null;
  vehicleNumber: string;
  driverName: string;
  challanNumber: string;
  deliveryPerson: string;
  tripNo?: number;
  bookNo?: string;
  outwardSlipNo?: string;
  remarks?: string;
  // Optional initial receipt on creation
  initialAmountReceived?: number;
  initialPaymentMode?: PaymentMode;
  initialPaymentRef?: string;
}

export interface UnifiedTripExpenseInput {
  id?: string;
  expenseDetail: string;
  amount: number;
  remark: string;
  partyName: string;
  paymentMode: PaymentMode;
}

export interface UnifiedItemInwardOutwardPayload {
  bookNo: string;
  tripNo: number;
  gadiNum: string;
  vehicleId?: string | null;
  driverName: string;
  inwardSlipNo?: string;
  outwardSlipNo?: string;

  // Inward part
  hasInward: boolean;
  inwardPartyId?: string;
  inwardDate?: string;
  inwardRawMaterialId?: string;
  inwardUnit?: WeightUnit;
  inwardQuantity?: number;
  inwardPurchaseRate?: number;
  inwardLoading?: number;
  inwardPaymentMode?: PaymentMode;
  inwardExistingId?: string;

  // Expenses part
  expenses: UnifiedTripExpenseInput[];

  // Outward part
  hasOutward: boolean;
  outwardPartyId?: string;
  outwardDate?: string;
  outwardProductId?: string;
  outwardQuantity?: number;
  outwardUnit?: string;
  outwardSellingRate?: number;
  outwardPaymentMode?: PaymentMode;
  outwardRemarks?: string;
  outwardExistingId?: string;
}

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

interface ERPContextValue {
  state: ERPState;
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  confirmOptions: ConfirmDialogOptions | null;
  requestConfirm: (options: ConfirmDialogOptions) => void;
  closeConfirm: () => void;
  resetDemoData: () => void;
  clearAllData: () => void;
  // Companies
  addCompany: (data: Omit<Company, 'id' | 'companyCode' | 'createdAt'>) => Company;
  updateCompany: (id: string, data: Partial<Company>) => void;
  deleteCompany: (id: string) => boolean;
  // Parties & Addresses
  addParty: (data: Omit<Party, 'id' | 'partyCode' | 'createdAt'>) => Party;
  updateParty: (id: string, data: Partial<Party>) => void;
  deleteParty: (id: string) => boolean;
  addAddress: (data: Omit<PartyAddress, 'id'>) => PartyAddress;
  updateAddress: (id: string, data: Partial<PartyAddress>) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (partyId: string, addressId: string) => void;
  // Raw Materials & Products
  addRawMaterial: (data: Omit<RawMaterial, 'id'>) => RawMaterial;
  updateRawMaterial: (id: string, data: Partial<RawMaterial>) => void;
  deleteRawMaterial: (id: string) => boolean;
  addProduct: (data: Omit<Product, 'id'>) => Product;
  updateProduct: (id: string, data: Partial<Product>) => void;
  deleteProduct: (id: string) => boolean;
  // Inward + Purchase Bill
  createInwardAndPurchase: (payload: InwardFormPayload) => boolean;
  updateInwardAndPurchase: (inwardId: string, payload: InwardFormPayload) => boolean;
  deleteInwardAndPurchase: (inwardId: string) => boolean;
  // Production
  createProduction: (payload: ProductionFormPayload) => boolean;
  updateProduction: (id: string, payload: ProductionFormPayload) => boolean;
  deleteProduction: (id: string) => boolean;
  // Outward + Sales Invoice
  createOutwardAndInvoice: (payload: OutwardFormPayload) => boolean;
  updateOutwardAndInvoice: (outwardId: string, payload: OutwardFormPayload) => boolean;
  deleteOutwardAndInvoice: (outwardId: string) => boolean;
  // Payments
  createCustomerPayment: (data: Omit<CustomerPayment, 'id' | 'receiptNumber' | 'financialYear' | 'createdAt'>) => boolean;
  updateCustomerPayment: (id: string, data: Partial<CustomerPayment>) => boolean;
  deleteCustomerPayment: (id: string) => void;
  createSupplierPayment: (data: Omit<SupplierPayment, 'id' | 'paymentNumber' | 'financialYear' | 'createdAt'>) => boolean;
  updateSupplierPayment: (id: string, data: Partial<SupplierPayment>) => boolean;
  deleteSupplierPayment: (id: string) => void;
  // Adjustments
  createAdjustment: (data: Omit<AdjustmentNote, 'id' | 'adjustmentNumber' | 'financialYear' | 'createdAt'>) => boolean;
  deleteAdjustment: (id: string) => void;
  // Vehicles & Expenses
  addVehicle: (data: Omit<Vehicle, 'id' | 'vehicleCode'>) => Vehicle;
  updateVehicle: (id: string, data: Partial<Vehicle>) => void;
  deleteVehicle: (id: string) => boolean;
  addVehicleExpense: (data: Omit<VehicleExpense, 'id' | 'financialYear'>) => void;
  updateVehicleExpense: (id: string, data: Partial<VehicleExpense>) => void;
  deleteVehicleExpense: (id: string) => void;
  // Stock adjustments
  addStockAdjustment: (data: Omit<StockAdjustment, 'id' | 'adjustmentNumber'>) => boolean;
  // Unified Item Inward-Outward Trip Voucher
  saveUnifiedItemInwardOutward: (payload: UnifiedItemInwardOutwardPayload) => boolean;
  deleteUnifiedTrip: (tripNo: number, inwardId?: string, outwardId?: string) => boolean;
  // Settings & Configurations
  updateSettings: (data: Partial<BusinessSettings>) => void;
  addPaymentMode: (mode: string) => void;
}

const ERPContext = createContext<ERPContextValue | null>(null);

function loadInitialState(): ERPState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ERPState;
      if (parsed && Array.isArray(parsed.parties) && parsed.settings) {
        return parsed;
      }
    }
  } catch {
    // fallback to empty state
  }
  return createEmptyERPState();
}

export const ERPProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ERPState>(loadInitialState);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmOptions, setConfirmOptions] = useState<ConfirmDialogOptions | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    async function initFromSupabase() {
      if (isSupabaseConfigured) {
        const remote = await loadERPStateFromSupabase();
        if (remote) {
          setState((prev) => ({
            ...prev,
            ...remote,
            settings: remote.settings || prev.settings,
          }));
        }
      }
    }
    initFromSupabase();
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => dismissToast(id), 4000);
    },
    [dismissToast]
  );

  const requestConfirm = useCallback((options: ConfirmDialogOptions) => {
    setConfirmOptions(options);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmOptions(null);
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createDemoERPState();
    setState(fresh);
    addToast({ type: 'info', title: 'Demo data restored', description: 'All Gujarat sample ERP records reloaded.' });
  }, [addToast]);

  const clearAllData = useCallback(() => {
    const empty = createEmptyERPState();
    setState(empty);
    addToast({ type: 'info', title: 'All data cleared', description: 'System reset to blank state.' });
  }, [addToast]);

  // ---------------- COMPANIES ----------------
  const addCompany = (data: Omit<Company, 'id' | 'companyCode' | 'createdAt'>): Company => {
    const code = `CMP-${String(state.companies.length + 1).padStart(3, '0')}`;
    const company: Company = {
      ...data,
      id: generateId('comp'),
      companyCode: code,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, companies: [company, ...prev.companies] }));
    upsertCompanyInSupabase(company);
    addToast({ type: 'success', title: 'Company added', description: company.name });
    return company;
  };

  const updateCompany = (id: string, data: Partial<Company>) => {
    setState((prev) => {
      const updated = prev.companies.map((c) => (c.id === id ? { ...c, ...data } : c));
      const target = updated.find((c) => c.id === id);
      if (target) upsertCompanyInSupabase(target);
      return { ...prev, companies: updated };
    });
    addToast({ type: 'success', title: 'Company updated' });
  };

  const deleteCompany = (id: string): boolean => {
    const linked = state.parties.some((p) => p.companyId === id);
    if (linked) {
      addToast({
        type: 'error',
        title: 'Cannot delete company',
        description: 'This company is linked to existing parties. Unlink parties first.',
      });
      return false;
    }
    setState((prev) => ({ ...prev, companies: prev.companies.filter((c) => c.id !== id) }));
    deleteRecordFromSupabase('companies', id);
    addToast({ type: 'success', title: 'Company deleted' });
    return true;
  };

  // ---------------- PARTIES & ADDRESSES ----------------
  const addParty = (data: Omit<Party, 'id' | 'partyCode' | 'createdAt'>): Party => {
    const partyCode = nextDocNumber(
      state.settings.partyPrefix || 'PRT',
      state.parties.map((p) => p.partyCode),
      ''
    ).replace('-/', '-');
    const party: Party = {
      ...data,
      id: generateId('party'),
      partyCode: `PRT-${String(state.parties.length + 1).padStart(4, '0')}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    void partyCode;
    setState((prev) => ({ ...prev, parties: [party, ...prev.parties] }));
    upsertPartyInSupabase(party);
    addToast({ type: 'success', title: 'Party saved', description: `${party.partyName} (${party.type})` });
    return party;
  };

  const updateParty = (id: string, data: Partial<Party>) => {
    setState((prev) => {
      const updated = prev.parties.map((p) => (p.id === id ? { ...p, ...data } : p));
      const target = updated.find((p) => p.id === id);
      if (target) upsertPartyInSupabase(target);
      return { ...prev, parties: updated };
    });
    addToast({ type: 'success', title: 'Party updated' });
  };

  const deleteParty = (id: string): boolean => {
    const hasTxns =
      state.salesInvoices.some((i) => i.partyId === id) ||
      state.purchaseBills.some((b) => b.partyId === id) ||
      state.customerPayments.some((p) => p.partyId === id) ||
      state.supplierPayments.some((p) => p.partyId === id) ||
      state.adjustments.some((a) => a.partyId === id);
    if (hasTxns) {
      addToast({
        type: 'error',
        title: 'Cannot delete party',
        description: 'Party has linked invoices, bills, or payments. Financial history must be preserved.',
      });
      return false;
    }
    setState((prev) => ({
      ...prev,
      parties: prev.parties.filter((p) => p.id !== id),
      partyAddresses: prev.partyAddresses.filter((a) => a.partyId !== id),
    }));
    deleteRecordFromSupabase('parties', id);
    addToast({ type: 'success', title: 'Party deleted' });
    return true;
  };

  const addAddress = (data: Omit<PartyAddress, 'id'>): PartyAddress => {
    const addr: PartyAddress = { ...data, id: generateId('addr') };
    const existingForParty = state.partyAddresses.filter((a) => a.partyId === data.partyId);
    const shouldBeDefault = data.isDefault || existingForParty.length === 0;
    const finalAddr = { ...addr, isDefault: shouldBeDefault };

    setState((prev) => {
      const updated = prev.partyAddresses.map((a) =>
        a.partyId === data.partyId && shouldBeDefault ? { ...a, isDefault: false } : a
      );
      return {
        ...prev,
        partyAddresses: [finalAddr, ...updated],
      };
    });
    upsertPartyAddressInSupabase(finalAddr);
    addToast({ type: 'success', title: 'Address added' });
    return finalAddr;
  };

  const updateAddress = (id: string, data: Partial<PartyAddress>) => {
    setState((prev) => {
      const target = prev.partyAddresses.find((a) => a.id === id);
      if (!target) return prev;
      return {
        ...prev,
        partyAddresses: prev.partyAddresses.map((a) => {
          if (a.id === id) return { ...a, ...data };
          if (data.isDefault && a.partyId === target.partyId) return { ...a, isDefault: false };
          return a;
        }),
      };
    });
    addToast({ type: 'success', title: 'Address updated' });
  };

  const deleteAddress = (id: string) => {
    setState((prev) => ({
      ...prev,
      partyAddresses: prev.partyAddresses.filter((a) => a.id !== id),
    }));
    deleteRecordFromSupabase('party_addresses', id);
    addToast({ type: 'success', title: 'Address removed' });
  };

  const setDefaultAddress = (partyId: string, addressId: string) => {
    setState((prev) => ({
      ...prev,
      partyAddresses: prev.partyAddresses.map((a) =>
        a.partyId === partyId ? { ...a, isDefault: a.id === addressId } : a
      ),
    }));
    addToast({ type: 'success', title: 'Default address updated' });
  };

  // ---------------- RAW MATERIALS & PRODUCTS ----------------
  const addRawMaterial = (data: Omit<RawMaterial, 'id'>): RawMaterial => {
    const item: RawMaterial = { ...data, id: generateId('rm') };
    setState((prev) => ({ ...prev, rawMaterials: [...prev.rawMaterials, item] }));
    upsertRawMaterialInSupabase(item);
    addToast({ type: 'success', title: 'Raw material added', description: item.name });
    return item;
  };

  const updateRawMaterial = (id: string, data: Partial<RawMaterial>) => {
    setState((prev) => {
      const updated = prev.rawMaterials.map((m) => (m.id === id ? { ...m, ...data } : m));
      const target = updated.find((m) => m.id === id);
      if (target) upsertRawMaterialInSupabase(target);
      return { ...prev, rawMaterials: updated };
    });
    addToast({ type: 'success', title: 'Raw material updated' });
  };

  const deleteRawMaterial = (id: string): boolean => {
    const used =
      state.inwardTransactions.some((t) => t.rawMaterialId === id) ||
      state.productionTransactions.some((p) => p.rawMaterialId === id);
    if (used) {
      addToast({
        type: 'error',
        title: 'Cannot delete material',
        description: 'Raw material is referenced in inward or production records.',
      });
      return false;
    }
    setState((prev) => ({ ...prev, rawMaterials: prev.rawMaterials.filter((m) => m.id !== id) }));
    deleteRecordFromSupabase('raw_materials', id);
    addToast({ type: 'success', title: 'Raw material deleted' });
    return true;
  };

  const addProduct = (data: Omit<Product, 'id'>): Product => {
    const item: Product = { ...data, id: generateId('prd') };
    setState((prev) => ({ ...prev, products: [...prev.products, item] }));
    upsertProductInSupabase(item);
    addToast({ type: 'success', title: 'Product added', description: item.name });
    return item;
  };

  const updateProduct = (id: string, data: Partial<Product>) => {
    setState((prev) => {
      const updated = prev.products.map((p) => (p.id === id ? { ...p, ...data } : p));
      const target = updated.find((p) => p.id === id);
      if (target) upsertProductInSupabase(target);
      return { ...prev, products: updated };
    });
    addToast({ type: 'success', title: 'Product updated' });
  };

  const deleteProduct = (id: string): boolean => {
    const used =
      state.productionTransactions.some((p) => p.productId === id) ||
      state.outwardTransactions.some((o) => o.productId === id);
    if (used) {
      addToast({
        type: 'error',
        title: 'Cannot delete product',
        description: 'Product is referenced in production or outward dispatch records.',
      });
      return false;
    }
    setState((prev) => ({ ...prev, products: prev.products.filter((p) => p.id !== id) }));
    deleteRecordFromSupabase('products', id);
    addToast({ type: 'success', title: 'Product deleted' });
    return true;
  };

  // ---------------- INWARD & PURCHASE BILL ----------------
  const computePurchaseTotals = (p: InwardFormPayload) => {
    const normalizedKg = toKg(p.quantity, p.unit);
    const subtotal = computePurchaseSubtotal(p.quantity, p.unit, p.purchaseRate, p.rateUnit);
    const taxableAmount = Math.max(0, round2(subtotal - p.discount + p.freightCharges));
    const taxAmount = p.gstMode === 'NONE' ? 0 : round2((taxableAmount * p.taxPercent) / 100);
    const cgst = p.gstMode === 'CGST_SGST' ? round2(taxAmount / 2) : 0;
    const sgst = p.gstMode === 'CGST_SGST' ? round2(taxAmount - cgst) : 0;
    const igst = p.gstMode === 'IGST' ? taxAmount : 0;
    const exactTotal = round2(taxableAmount + taxAmount);
    const finalAmount = Math.round(exactTotal);
    const roundOff = round2(finalAmount - exactTotal);
    return { normalizedKg, subtotal, taxableAmount, taxAmount, cgst, sgst, igst, roundOff, finalAmount };
  };

  const createInwardAndPurchase = (payload: InwardFormPayload): boolean => {
    const party = state.parties.find((pt) => pt.id === payload.partyId);
    if (!party) {
      addToast({ type: 'error', title: 'Select a valid supplier' });
      return false;
    }
    const fy = getFinancialYear(payload.date);
    const fyShort = fy.replace('FY ', '');
    const inwardNumber = nextDocNumber(
      state.settings.inwardPrefix || 'INW',
      state.inwardTransactions.map((i) => i.inwardNumber),
      fyShort
    );
    const purchaseNumber = nextDocNumber(
      state.settings.purchasePrefix || 'PUR',
      state.purchaseBills.map((b) => b.purchaseNumber),
      fyShort
    );

    const inwardId = generateId('inw');
    const billId = generateId('bill');
    const calc = computePurchaseTotals(payload);

    const inward: InwardTransaction = {
      id: inwardId,
      inwardNumber,
      purchaseBillId: billId,
      date: payload.date,
      financialYear: fy,
      partyId: payload.partyId,
      companyId: party.companyId,
      rawMaterialId: payload.rawMaterialId,
      quantity: payload.quantity,
      unit: payload.unit,
      normalizedKg: calc.normalizedKg,
      purchaseRate: payload.purchaseRate,
      rateUnit: payload.rateUnit,
      subtotal: calc.subtotal,
      discount: payload.discount,
      freightCharges: payload.freightCharges,
      taxPercent: payload.gstMode === 'NONE' ? 0 : payload.taxPercent,
      taxAmount: calc.taxAmount,
      finalAmount: calc.finalAmount,
      paymentDueDate: payload.paymentDueDate,
      vehicleType: payload.vehicleType,
      vehicleId: payload.vehicleId,
      vehicleNumber: payload.vehicleNumber,
      driverName: payload.driverName,
      challanNumber: payload.challanNumber,
      factoryDeliveryAddress: payload.factoryDeliveryAddress,
      deliveryPerson: payload.deliveryPerson,
      tripNo: payload.tripNo,
      bookNo: payload.bookNo,
      inwardSlipNo: payload.inwardSlipNo,
      loadingCharges: payload.loadingCharges,
      remarks: payload.remarks,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    const bill: PurchaseBill = {
      id: billId,
      purchaseNumber,
      inwardTransactionId: inwardId,
      date: payload.date,
      dueDate: payload.paymentDueDate,
      financialYear: fy,
      partyId: payload.partyId,
      companyId: party.companyId,
      rawMaterialId: payload.rawMaterialId,
      quantity: payload.quantity,
      unit: payload.unit,
      normalizedKg: calc.normalizedKg,
      rate: payload.purchaseRate,
      rateUnit: payload.rateUnit,
      subtotal: calc.subtotal,
      discount: payload.discount,
      freightCharges: payload.freightCharges,
      taxableAmount: calc.taxableAmount,
      taxPercent: payload.gstMode === 'NONE' ? 0 : payload.taxPercent,
      gstMode: payload.gstMode,
      cgst: calc.cgst,
      sgst: calc.sgst,
      igst: calc.igst,
      taxAmount: calc.taxAmount,
      roundOff: calc.roundOff,
      finalAmount: calc.finalAmount,
      challanNumber: payload.challanNumber,
      vehicleNumber: payload.vehicleNumber,
      remarks: payload.remarks,
    };

    let newPayment: SupplierPayment | null = null;
    if (payload.initialAmountPaid && payload.initialAmountPaid > 0) {
      const allocAmt = Math.min(payload.initialAmountPaid, calc.finalAmount);
      const isAdvance = payload.initialAmountPaid > calc.finalAmount;
      newPayment = {
        id: generateId('spay'),
        paymentNumber: nextDocNumber(
          state.settings.paymentPrefix || 'PAY',
          state.supplierPayments.map((p) => p.paymentNumber),
          fyShort
        ),
        date: payload.date,
        financialYear: fy,
        partyId: payload.partyId,
        amount: payload.initialAmountPaid,
        paymentMode: payload.initialPaymentMode || 'Cash',
        referenceNumber: payload.initialPaymentRef,
        isAdvance,
        allocations: [{ purchaseBillId: billId, amount: allocAmt }],
        remarks: `Payment recorded with ${inwardNumber}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
    }

    setState((prev) => ({
      ...prev,
      inwardTransactions: [inward, ...prev.inwardTransactions],
      purchaseBills: [bill, ...prev.purchaseBills],
      supplierPayments: newPayment ? [newPayment, ...prev.supplierPayments] : prev.supplierPayments,
    }));
    upsertInwardAndBillInSupabase(inward, bill);
    if (newPayment) upsertSupplierPaymentInSupabase(newPayment);

    addToast({
      type: 'success',
      title: 'Inward & Purchase Bill created',
      description: `${inwardNumber} linked with ${purchaseNumber}`,
    });
    return true;
  };

  const updateInwardAndPurchase = (inwardId: string, payload: InwardFormPayload): boolean => {
    const existing = state.inwardTransactions.find((i) => i.id === inwardId);
    const existingBill = state.purchaseBills.find((b) => b.inwardTransactionId === inwardId);
    if (!existing || !existingBill) return false;

    const party = state.parties.find((pt) => pt.id === payload.partyId);
    if (!party) return false;

    const calc = computePurchaseTotals(payload);

    // Check raw material stock integrity if material changed or quantity reduced
    if (existing.rawMaterialId === payload.rawMaterialId) {
      const stock = getRawMaterialStock(state, existing.rawMaterialId);
      const afterStock = (stock?.availableStockKg ?? 0) - existing.normalizedKg + calc.normalizedKg;
      if (afterStock < -0.001) {
        addToast({
          type: 'error',
          title: 'Negative raw material stock prevented',
          description: 'Reducing this inward quantity would make available stock negative.',
        });
        return false;
      }
    } else {
      const oldStock = getRawMaterialStock(state, existing.rawMaterialId);
      if ((oldStock?.availableStockKg ?? 0) - existing.normalizedKg < -0.001) {
        addToast({
          type: 'error',
          title: 'Cannot change raw material',
          description: 'Previous material quantity has already been consumed in production.',
        });
        return false;
      }
    }

    // Check settled payments against bill
    const billFin = getPurchaseBillFinancials(state, existingBill);
    if (calc.finalAmount < billFin.settledAmount - 0.01) {
      addToast({
        type: 'error',
        title: 'Bill amount below settled payments',
        description: `Already settled ${billFin.settledAmount.toLocaleString('en-IN')}. Adjust payments/debit notes first.`,
      });
      return false;
    }

    const fy = getFinancialYear(payload.date);

    setState((prev) => ({
      ...prev,
      inwardTransactions: prev.inwardTransactions.map((i) =>
        i.id === inwardId
          ? {
              ...i,
              date: payload.date,
              financialYear: fy,
              partyId: payload.partyId,
              companyId: party.companyId,
              rawMaterialId: payload.rawMaterialId,
              quantity: payload.quantity,
              unit: payload.unit,
              normalizedKg: calc.normalizedKg,
              purchaseRate: payload.purchaseRate,
              rateUnit: payload.rateUnit,
              subtotal: calc.subtotal,
              discount: payload.discount,
              freightCharges: payload.freightCharges,
              taxPercent: payload.gstMode === 'NONE' ? 0 : payload.taxPercent,
              taxAmount: calc.taxAmount,
              finalAmount: calc.finalAmount,
              paymentDueDate: payload.paymentDueDate,
              vehicleType: payload.vehicleType,
              vehicleId: payload.vehicleId,
              vehicleNumber: payload.vehicleNumber,
              driverName: payload.driverName,
              challanNumber: payload.challanNumber,
              factoryDeliveryAddress: payload.factoryDeliveryAddress,
              deliveryPerson: payload.deliveryPerson,
              tripNo: payload.tripNo !== undefined ? payload.tripNo : i.tripNo,
              bookNo: payload.bookNo !== undefined ? payload.bookNo : i.bookNo,
              inwardSlipNo: payload.inwardSlipNo !== undefined ? payload.inwardSlipNo : i.inwardSlipNo,
              loadingCharges: payload.loadingCharges !== undefined ? payload.loadingCharges : i.loadingCharges,
              remarks: payload.remarks,
            }
          : i
      ),
      purchaseBills: prev.purchaseBills.map((b) =>
        b.id === existingBill.id
          ? {
              ...b,
              date: payload.date,
              dueDate: payload.paymentDueDate,
              financialYear: fy,
              partyId: payload.partyId,
              companyId: party.companyId,
              rawMaterialId: payload.rawMaterialId,
              quantity: payload.quantity,
              unit: payload.unit,
              normalizedKg: calc.normalizedKg,
              rate: payload.purchaseRate,
              rateUnit: payload.rateUnit,
              subtotal: calc.subtotal,
              discount: payload.discount,
              freightCharges: payload.freightCharges,
              taxableAmount: calc.taxableAmount,
              taxPercent: payload.gstMode === 'NONE' ? 0 : payload.taxPercent,
              gstMode: payload.gstMode,
              cgst: calc.cgst,
              sgst: calc.sgst,
              igst: calc.igst,
              taxAmount: calc.taxAmount,
              roundOff: calc.roundOff,
              finalAmount: calc.finalAmount,
              challanNumber: payload.challanNumber,
              vehicleNumber: payload.vehicleNumber,
              remarks: payload.remarks,
            }
          : b
      ),
    }));

    addToast({ type: 'success', title: 'Inward & Purchase Bill updated' });
    return true;
  };

  const deleteInwardAndPurchase = (inwardId: string): boolean => {
    const existing = state.inwardTransactions.find((i) => i.id === inwardId);
    const existingBill = state.purchaseBills.find((b) => b.inwardTransactionId === inwardId);
    if (!existing || !existingBill) return false;

    const stock = getRawMaterialStock(state, existing.rawMaterialId);
    if ((stock?.availableStockKg ?? 0) - existing.normalizedKg < -0.001) {
      addToast({
        type: 'error',
        title: 'Cannot delete inward entry',
        description: 'Deleting this inward entry would result in negative raw material stock.',
      });
      return false;
    }

    const fin = getPurchaseBillFinancials(state, existingBill);
    if (fin.settledAmount > 0.01) {
      addToast({
        type: 'error',
        title: 'Linked payments exist',
        description: 'Delete or unallocate supplier payments / debit notes linked to this purchase bill first.',
      });
      return false;
    }

    setState((prev) => ({
      ...prev,
      inwardTransactions: prev.inwardTransactions.filter((i) => i.id !== inwardId),
      purchaseBills: prev.purchaseBills.filter((b) => b.id !== existingBill.id),
    }));
    deleteRecordFromSupabase('inward_transactions', inwardId);
    addToast({ type: 'success', title: 'Inward & Purchase Bill deleted' });
    return true;
  };

  // ---------------- PRODUCTION ----------------
  const createProduction = (payload: ProductionFormPayload): boolean => {
    const rawQty = payload.rawMaterialConsumed ?? 0;
    const rawUnit = payload.consumptionUnit ?? 'TON';
    const rawId = payload.rawMaterialId ?? '';
    const consumedKg = rawId && rawQty > 0 ? toKg(rawQty, rawUnit) : 0;

    if (consumedKg > 0) {
      const matStock = getRawMaterialStock(state, rawId);
      if (!matStock || matStock.availableStockKg < consumedKg - 0.001) {
        addToast({
          type: 'error',
          title: 'Insufficient raw material stock',
          description: `Available: ${matStock ? matStock.availableStockKg.toLocaleString('en-IN') : 0} KG, Required: ${consumedKg.toLocaleString('en-IN')} KG.`,
        });
        return false;
      }
    }

    if (!payload.productId) {
      addToast({ type: 'error', title: 'Select a finished product' });
      return false;
    }

    if (payload.damagedRejected < 0 || payload.damagedRejected > payload.totalManufactured) {
      addToast({
        type: 'error',
        title: 'Invalid brick count',
        description: 'Perfectly ready bricks cannot exceed total manufactured.',
      });
      return false;
    }

    const netGoodBricks = payload.totalManufactured - payload.damagedRejected;
    const fy = getFinancialYear(payload.date);
    const prodNo = nextDocNumber(
      state.settings.productionPrefix || 'PRD',
      state.productionTransactions.map((p) => p.productionNumber),
      fy.replace('FY ', '')
    );

    const prod: ProductionTransaction = {
      id: generateId('prod'),
      productionNumber: prodNo,
      date: payload.date,
      financialYear: fy,
      batchNumber: payload.batchNumber,
      rawMaterialId: rawId,
      rawMaterialConsumed: rawQty,
      consumptionUnit: rawUnit,
      normalizedConsumedKg: consumedKg,
      productId: payload.productId,
      totalManufactured: payload.totalManufactured,
      damagedRejected: payload.damagedRejected,
      netGoodBricks,
      remarks: payload.remarks,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setState((prev) => ({
      ...prev,
      productionTransactions: [prod, ...prev.productionTransactions],
    }));
    upsertProductionInSupabase(prod);

    addToast({
      type: 'success',
      title: 'Production batch recorded',
      description: `${prodNo}: +${netGoodBricks.toLocaleString('en-IN')} good bricks`,
    });
    return true;
  };

  const updateProduction = (id: string, payload: ProductionFormPayload): boolean => {
    const existing = state.productionTransactions.find((p) => p.id === id);
    if (!existing) return false;
    if (payload.damagedRejected < 0 || payload.damagedRejected > payload.totalManufactured) {
      addToast({ type: 'error', title: 'Perfectly ready bricks cannot exceed total manufactured' });
      return false;
    }

    const rawQty = payload.rawMaterialConsumed ?? 0;
    const rawUnit = payload.consumptionUnit ?? 'TON';
    const rawId = payload.rawMaterialId ?? '';
    const newConsumedKg = rawId && rawQty > 0 ? toKg(rawQty, rawUnit) : 0;

    if (newConsumedKg > 0) {
      const matStock = getRawMaterialStock(state, rawId);
      const availableMat =
        (matStock?.availableStockKg ?? 0) +
        (existing.rawMaterialId === rawId ? existing.normalizedConsumedKg : 0);
      if (availableMat < newConsumedKg - 0.001) {
        addToast({ type: 'error', title: 'Insufficient raw material stock for updated consumption' });
        return false;
      }
    }

    const newNetGood = payload.totalManufactured - payload.damagedRejected;
    if (existing.productId === payload.productId) {
      const prodStock = getProductStock(state, existing.productId);
      const afterProd = (prodStock?.availableStock ?? 0) - existing.netGoodBricks + newNetGood;
      if (afterProd < 0) {
        addToast({ type: 'error', title: 'Cannot reduce production below already dispatched bricks' });
        return false;
      }
    } else {
      const oldProdStock = getProductStock(state, existing.productId);
      if ((oldProdStock?.availableStock ?? 0) - existing.netGoodBricks < 0) {
        addToast({ type: 'error', title: 'Previous product stock already dispatched' });
        return false;
      }
    }

    const fy = getFinancialYear(payload.date);
    setState((prev) => ({
      ...prev,
      productionTransactions: prev.productionTransactions.map((p) =>
        p.id === id
          ? {
              ...p,
              date: payload.date,
              financialYear: fy,
              batchNumber: payload.batchNumber,
              rawMaterialId: rawId,
              rawMaterialConsumed: rawQty,
              consumptionUnit: rawUnit,
              normalizedConsumedKg: newConsumedKg,
              productId: payload.productId,
              totalManufactured: payload.totalManufactured,
              damagedRejected: payload.damagedRejected,
              netGoodBricks: newNetGood,
              remarks: payload.remarks,
            }
          : p
      ),
    }));
    addToast({ type: 'success', title: 'Production entry updated' });
    return true;
  };

  const deleteProduction = (id: string): boolean => {
    const existing = state.productionTransactions.find((p) => p.id === id);
    if (!existing) return false;
    const prodStock = getProductStock(state, existing.productId);
    if ((prodStock?.availableStock ?? 0) - existing.netGoodBricks < 0) {
      addToast({
        type: 'error',
        title: 'Cannot delete production batch',
        description: 'Bricks from this batch have already been dispatched.',
      });
      return false;
    }
    setState((prev) => ({
      ...prev,
      productionTransactions: prev.productionTransactions.filter((p) => p.id !== id),
    }));
    deleteRecordFromSupabase('production_transactions', id);
    addToast({ type: 'success', title: 'Production entry deleted' });
    return true;
  };

  // ---------------- OUTWARD & SALES INVOICE ----------------
  const computeSalesTotals = (p: OutwardFormPayload) => {
    const subtotal = computeSalesSubtotal(p.quantity, p.sellingRate, p.rateUnit);
    const taxableAmount = Math.max(0, round2(subtotal - p.discount + p.additionalCharges));
    const taxAmount = p.gstMode === 'NONE' ? 0 : round2((taxableAmount * p.taxPercent) / 100);
    const cgst = p.gstMode === 'CGST_SGST' ? round2(taxAmount / 2) : 0;
    const sgst = p.gstMode === 'CGST_SGST' ? round2(taxAmount - cgst) : 0;
    const igst = p.gstMode === 'IGST' ? taxAmount : 0;
    const exactTotal = round2(taxableAmount + taxAmount);
    const finalAmount = Math.round(exactTotal);
    const roundOff = round2(finalAmount - exactTotal);
    return { subtotal, taxableAmount, taxAmount, cgst, sgst, igst, roundOff, finalAmount };
  };

  const createOutwardAndInvoice = (payload: OutwardFormPayload): boolean => {
    const party = state.parties.find((pt) => pt.id === payload.partyId);
    if (!party) {
      addToast({ type: 'error', title: 'Select a valid customer' });
      return false;
    }
    const stock = getProductStock(state, payload.productId);
    if (!stock || stock.availableStock < payload.quantity) {
      addToast({
        type: 'error',
        title: 'Insufficient finished brick stock',
        description: `Available: ${(stock?.availableStock ?? 0).toLocaleString('en-IN')} PCS, Requested: ${payload.quantity.toLocaleString('en-IN')} PCS.`,
      });
      return false;
    }

    const fy = getFinancialYear(payload.date);
    const fyShort = fy.replace('FY ', '');
    const outwardNumber = nextDocNumber(
      state.settings.outwardPrefix || 'OUT',
      state.outwardTransactions.map((o) => o.outwardNumber),
      fyShort
    );
    const invoiceNumber = nextDocNumber(
      state.settings.invoicePrefix || 'INV',
      state.salesInvoices.map((i) => i.invoiceNumber),
      fyShort
    );

    const outwardId = generateId('out');
    const invoiceId = generateId('inv');
    const calc = computeSalesTotals(payload);

    const outward: OutwardTransaction = {
      id: outwardId,
      outwardNumber,
      salesInvoiceId: invoiceId,
      date: payload.date,
      financialYear: fy,
      partyId: payload.partyId,
      companyId: party.companyId,
      deliveryAddressId: payload.deliveryAddressId,
      productId: payload.productId,
      quantity: payload.quantity,
      unit: payload.unit,
      sellingRate: payload.sellingRate,
      rateUnit: payload.rateUnit,
      subtotal: calc.subtotal,
      discount: payload.discount,
      additionalCharges: payload.additionalCharges,
      taxPercent: payload.gstMode === 'NONE' ? 0 : payload.taxPercent,
      taxAmount: calc.taxAmount,
      finalAmount: calc.finalAmount,
      paymentDueDate: payload.paymentDueDate,
      vehicleType: payload.vehicleType,
      vehicleId: payload.vehicleId,
      vehicleNumber: payload.vehicleNumber,
      driverName: payload.driverName,
      challanNumber: payload.challanNumber,
      deliveryPerson: payload.deliveryPerson,
      tripNo: payload.tripNo,
      bookNo: payload.bookNo,
      outwardSlipNo: payload.outwardSlipNo,
      remarks: payload.remarks,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    const invoice: SalesInvoice = {
      id: invoiceId,
      invoiceNumber,
      outwardTransactionId: outwardId,
      date: payload.date,
      dueDate: payload.paymentDueDate,
      financialYear: fy,
      partyId: payload.partyId,
      companyId: party.companyId,
      deliveryAddressId: payload.deliveryAddressId,
      productId: payload.productId,
      quantity: payload.quantity,
      unit: payload.unit,
      rate: payload.sellingRate,
      rateUnit: payload.rateUnit,
      subtotal: calc.subtotal,
      discount: payload.discount,
      additionalCharges: payload.additionalCharges,
      taxableAmount: calc.taxableAmount,
      taxPercent: payload.gstMode === 'NONE' ? 0 : payload.taxPercent,
      gstMode: payload.gstMode,
      cgst: calc.cgst,
      sgst: calc.sgst,
      igst: calc.igst,
      taxAmount: calc.taxAmount,
      roundOff: calc.roundOff,
      finalAmount: calc.finalAmount,
      challanNumber: payload.challanNumber,
      vehicleNumber: payload.vehicleNumber,
      remarks: payload.remarks,
    };

    let newReceipt: CustomerPayment | null = null;
    if (payload.initialAmountReceived && payload.initialAmountReceived > 0) {
      const allocAmt = Math.min(payload.initialAmountReceived, calc.finalAmount);
      const isAdvance = payload.initialAmountReceived > calc.finalAmount;
      newReceipt = {
        id: generateId('cpay'),
        receiptNumber: nextDocNumber(
          state.settings.receiptPrefix || 'RCP',
          state.customerPayments.map((p) => p.receiptNumber),
          fyShort
        ),
        date: payload.date,
        financialYear: fy,
        partyId: payload.partyId,
        amount: payload.initialAmountReceived,
        paymentMode: payload.initialPaymentMode || 'Cash',
        referenceNumber: payload.initialPaymentRef,
        isAdvance,
        allocations: [{ invoiceId, amount: allocAmt }],
        remarks: `Receipt recorded with ${outwardNumber}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
    }

    setState((prev) => ({
      ...prev,
      outwardTransactions: [outward, ...prev.outwardTransactions],
      salesInvoices: [invoice, ...prev.salesInvoices],
      customerPayments: newReceipt ? [newReceipt, ...prev.customerPayments] : prev.customerPayments,
    }));
    upsertOutwardAndInvoiceInSupabase(outward, invoice);
    if (newReceipt) upsertCustomerPaymentInSupabase(newReceipt);

    addToast({
      type: 'success',
      title: 'Dispatch & Sales Invoice created',
      description: `${outwardNumber} linked with ${invoiceNumber}`,
    });
    return true;
  };

  const updateOutwardAndInvoice = (outwardId: string, payload: OutwardFormPayload): boolean => {
    const existing = state.outwardTransactions.find((o) => o.id === outwardId);
    const existingInv = state.salesInvoices.find((i) => i.outwardTransactionId === outwardId);
    if (!existing || !existingInv) return false;
    const party = state.parties.find((pt) => pt.id === payload.partyId);
    if (!party) return false;

    const stock = getProductStock(state, payload.productId);
    const available =
      (stock?.availableStock ?? 0) + (existing.productId === payload.productId ? existing.quantity : 0);
    if (available < payload.quantity) {
      addToast({
        type: 'error',
        title: 'Insufficient finished brick stock',
        description: `Maximum dispatchable quantity: ${available.toLocaleString('en-IN')} PCS.`,
      });
      return false;
    }

    const calc = computeSalesTotals(payload);
    const invFin = getSalesInvoiceFinancials(state, existingInv);
    if (calc.finalAmount < invFin.settledAmount - 0.01) {
      addToast({
        type: 'error',
        title: 'Invoice total below settled receipts',
        description: `Already settled ${invFin.settledAmount.toLocaleString('en-IN')}. Adjust receipts/credit notes first.`,
      });
      return false;
    }

    const fy = getFinancialYear(payload.date);

    setState((prev) => ({
      ...prev,
      outwardTransactions: prev.outwardTransactions.map((o) =>
        o.id === outwardId
          ? {
              ...o,
              date: payload.date,
              financialYear: fy,
              partyId: payload.partyId,
              companyId: party.companyId,
              deliveryAddressId: payload.deliveryAddressId,
              productId: payload.productId,
              quantity: payload.quantity,
              unit: payload.unit,
              sellingRate: payload.sellingRate,
              rateUnit: payload.rateUnit,
              subtotal: calc.subtotal,
              discount: payload.discount,
              additionalCharges: payload.additionalCharges,
              taxPercent: payload.gstMode === 'NONE' ? 0 : payload.taxPercent,
              taxAmount: calc.taxAmount,
              finalAmount: calc.finalAmount,
              paymentDueDate: payload.paymentDueDate,
              vehicleType: payload.vehicleType,
              vehicleId: payload.vehicleId,
              vehicleNumber: payload.vehicleNumber,
              driverName: payload.driverName,
              challanNumber: payload.challanNumber,
              deliveryPerson: payload.deliveryPerson,
              tripNo: payload.tripNo !== undefined ? payload.tripNo : o.tripNo,
              bookNo: payload.bookNo !== undefined ? payload.bookNo : o.bookNo,
              outwardSlipNo: payload.outwardSlipNo !== undefined ? payload.outwardSlipNo : o.outwardSlipNo,
              remarks: payload.remarks,
            }
          : o
      ),
      salesInvoices: prev.salesInvoices.map((i) =>
        i.id === existingInv.id
          ? {
              ...i,
              date: payload.date,
              dueDate: payload.paymentDueDate,
              financialYear: fy,
              partyId: payload.partyId,
              companyId: party.companyId,
              deliveryAddressId: payload.deliveryAddressId,
              productId: payload.productId,
              quantity: payload.quantity,
              unit: payload.unit,
              rate: payload.sellingRate,
              rateUnit: payload.rateUnit,
              subtotal: calc.subtotal,
              discount: payload.discount,
              additionalCharges: payload.additionalCharges,
              taxableAmount: calc.taxableAmount,
              taxPercent: payload.gstMode === 'NONE' ? 0 : payload.taxPercent,
              gstMode: payload.gstMode,
              cgst: calc.cgst,
              sgst: calc.sgst,
              igst: calc.igst,
              taxAmount: calc.taxAmount,
              roundOff: calc.roundOff,
              finalAmount: calc.finalAmount,
              challanNumber: payload.challanNumber,
              vehicleNumber: payload.vehicleNumber,
              remarks: payload.remarks,
            }
          : i
      ),
    }));

    addToast({ type: 'success', title: 'Outward & Sales Invoice updated' });
    return true;
  };

  const deleteOutwardAndInvoice = (outwardId: string): boolean => {
    const existingInv = state.salesInvoices.find((i) => i.outwardTransactionId === outwardId);
    if (!existingInv) return false;

    const fin = getSalesInvoiceFinancials(state, existingInv);
    if (fin.settledAmount > 0.01) {
      addToast({
        type: 'error',
        title: 'Linked receipts exist',
        description: 'Delete or unallocate customer payments / credit notes linked to this invoice first.',
      });
      return false;
    }

    setState((prev) => ({
      ...prev,
      outwardTransactions: prev.outwardTransactions.filter((o) => o.id !== outwardId),
      salesInvoices: prev.salesInvoices.filter((i) => i.id !== existingInv.id),
    }));
    deleteRecordFromSupabase('outward_transactions', outwardId);
    addToast({ type: 'success', title: 'Outward & Sales Invoice deleted' });
    return true;
  };

  // ---------------- PAYMENTS ----------------
  const createCustomerPayment = (
    data: Omit<CustomerPayment, 'id' | 'receiptNumber' | 'financialYear' | 'createdAt'>
  ): boolean => {
    const allocTotal = round2(data.allocations.reduce((s, a) => s + a.amount, 0));
    if (allocTotal > data.amount + 0.01) {
      addToast({ type: 'error', title: 'Allocated total exceeds payment amount' });
      return false;
    }
    const uniqueInv = new Set(data.allocations.map((a) => a.invoiceId));
    if (uniqueInv.size !== data.allocations.length) {
      addToast({ type: 'error', title: 'Duplicate invoice allocation prevented' });
      return false;
    }
    for (const alloc of data.allocations) {
      const inv = state.salesInvoices.find((i) => i.id === alloc.invoiceId);
      if (!inv) return false;
      const fin = getSalesInvoiceFinancials(state, inv);
      if (alloc.amount > fin.pendingAmount + 0.01) {
        addToast({
          type: 'error',
          title: 'Over-allocation prevented',
          description: `Invoice ${inv.invoiceNumber} has only ${fin.pendingAmount.toLocaleString('en-IN')} pending.`,
        });
        return false;
      }
    }

    const fy = getFinancialYear(data.date);
    const receiptNumber = nextDocNumber(
      state.settings.receiptPrefix || 'RCP',
      state.customerPayments.map((p) => p.receiptNumber),
      fy.replace('FY ', '')
    );
    const payment: CustomerPayment = {
      ...data,
      id: generateId('cpay'),
      receiptNumber,
      financialYear: fy,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, customerPayments: [payment, ...prev.customerPayments] }));
    upsertCustomerPaymentInSupabase(payment);
    addToast({ type: 'success', title: 'Customer receipt recorded', description: receiptNumber });
    return true;
  };

  const updateCustomerPayment = (id: string, data: Partial<CustomerPayment>): boolean => {
    const existing = state.customerPayments.find((p) => p.id === id);
    if (!existing) return false;
    const merged = { ...existing, ...data };
    const allocTotal = round2(merged.allocations.reduce((s, a) => s + a.amount, 0));
    if (allocTotal > merged.amount + 0.01) {
      addToast({ type: 'error', title: 'Allocated total exceeds payment amount' });
      return false;
    }
    setState((prev) => ({
      ...prev,
      customerPayments: prev.customerPayments.map((p) => (p.id === id ? merged : p)),
    }));
    upsertCustomerPaymentInSupabase(merged);
    addToast({ type: 'success', title: 'Customer receipt updated' });
    return true;
  };

  const deleteCustomerPayment = (id: string) => {
    setState((prev) => ({
      ...prev,
      customerPayments: prev.customerPayments.filter((p) => p.id !== id),
    }));
    deleteRecordFromSupabase('customer_payments', id);
    addToast({ type: 'success', title: 'Customer receipt deleted & balances recalculated' });
  };

  const createSupplierPayment = (
    data: Omit<SupplierPayment, 'id' | 'paymentNumber' | 'financialYear' | 'createdAt'>
  ): boolean => {
    const allocTotal = round2(data.allocations.reduce((s, a) => s + a.amount, 0));
    if (allocTotal > data.amount + 0.01) {
      addToast({ type: 'error', title: 'Allocated total exceeds payment amount' });
      return false;
    }
    const uniqueBills = new Set(data.allocations.map((a) => a.purchaseBillId));
    if (uniqueBills.size !== data.allocations.length) {
      addToast({ type: 'error', title: 'Duplicate purchase bill allocation prevented' });
      return false;
    }
    for (const alloc of data.allocations) {
      const bill = state.purchaseBills.find((b) => b.id === alloc.purchaseBillId);
      if (!bill) return false;
      const fin = getPurchaseBillFinancials(state, bill);
      if (alloc.amount > fin.pendingAmount + 0.01) {
        addToast({
          type: 'error',
          title: 'Over-allocation prevented',
          description: `Bill ${bill.purchaseNumber} has only ${fin.pendingAmount.toLocaleString('en-IN')} pending.`,
        });
        return false;
      }
    }

    const fy = getFinancialYear(data.date);
    const paymentNumber = nextDocNumber(
      state.settings.paymentPrefix || 'PAY',
      state.supplierPayments.map((p) => p.paymentNumber),
      fy.replace('FY ', '')
    );
    const payment: SupplierPayment = {
      ...data,
      id: generateId('spay'),
      paymentNumber,
      financialYear: fy,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, supplierPayments: [payment, ...prev.supplierPayments] }));
    upsertSupplierPaymentInSupabase(payment);
    addToast({ type: 'success', title: 'Supplier payment recorded', description: paymentNumber });
    return true;
  };

  const updateSupplierPayment = (id: string, data: Partial<SupplierPayment>): boolean => {
    const existing = state.supplierPayments.find((p) => p.id === id);
    if (!existing) return false;
    const merged = { ...existing, ...data };
    const allocTotal = round2(merged.allocations.reduce((s, a) => s + a.amount, 0));
    if (allocTotal > merged.amount + 0.01) {
      addToast({ type: 'error', title: 'Allocated total exceeds payment amount' });
      return false;
    }
    setState((prev) => ({
      ...prev,
      supplierPayments: prev.supplierPayments.map((p) => (p.id === id ? merged : p)),
    }));
    upsertSupplierPaymentInSupabase(merged);
    addToast({ type: 'success', title: 'Supplier payment updated' });
    return true;
  };

  const deleteSupplierPayment = (id: string) => {
    setState((prev) => ({
      ...prev,
      supplierPayments: prev.supplierPayments.filter((p) => p.id !== id),
    }));
    deleteRecordFromSupabase('supplier_payments', id);
    addToast({ type: 'success', title: 'Supplier payment deleted & balances recalculated' });
  };

  // ---------------- ADJUSTMENTS ----------------
  const createAdjustment = (
    data: Omit<AdjustmentNote, 'id' | 'adjustmentNumber' | 'financialYear' | 'createdAt'>
  ): boolean => {
    if (data.type === 'Credit Note' && data.referenceType === 'Sales Invoice' && data.referenceId) {
      const inv = state.salesInvoices.find((i) => i.id === data.referenceId);
      if (inv) {
        const fin = getSalesInvoiceFinancials(state, inv);
        if (data.amount > fin.pendingAmount + 0.01) {
          addToast({
            type: 'error',
            title: 'Credit note exceeds invoice pending amount',
            description: `Pending on ${inv.invoiceNumber}: ${fin.pendingAmount.toLocaleString('en-IN')}`,
          });
          return false;
        }
      }
    }
    if (data.type === 'Debit Note' && data.referenceType === 'Purchase Bill' && data.referenceId) {
      const bill = state.purchaseBills.find((b) => b.id === data.referenceId);
      if (bill) {
        const fin = getPurchaseBillFinancials(state, bill);
        if (data.amount > fin.pendingAmount + 0.01) {
          addToast({
            type: 'error',
            title: 'Debit note exceeds bill pending amount',
            description: `Pending on ${bill.purchaseNumber}: ${fin.pendingAmount.toLocaleString('en-IN')}`,
          });
          return false;
        }
      }
    }

    const fy = getFinancialYear(data.date);
    const adjustmentNumber = nextDocNumber(
      state.settings.adjustmentPrefix || 'ADJ',
      state.adjustments.map((a) => a.adjustmentNumber),
      fy.replace('FY ', '')
    );

    const note: AdjustmentNote = {
      ...data,
      id: generateId('adj'),
      adjustmentNumber,
      financialYear: fy,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setState((prev) => ({ ...prev, adjustments: [note, ...prev.adjustments] }));
    upsertAdjustmentInSupabase(note);
    addToast({ type: 'success', title: `${data.type} recorded`, description: adjustmentNumber });
    return true;
  };

  const deleteAdjustment = (id: string) => {
    setState((prev) => ({ ...prev, adjustments: prev.adjustments.filter((a) => a.id !== id) }));
    deleteRecordFromSupabase('adjustment_notes', id);
    addToast({ type: 'success', title: 'Adjustment note deleted' });
  };

  // ---------------- VEHICLES & EXPENSES ----------------
  const addVehicle = (data: Omit<Vehicle, 'id' | 'vehicleCode'>): Vehicle => {
    const vehicle: Vehicle = {
      ...data,
      id: generateId('veh'),
      vehicleCode: `VEH-${String(state.vehicles.length + 1).padStart(3, '0')}`,
    };
    setState((prev) => ({ ...prev, vehicles: [...prev.vehicles, vehicle] }));
    upsertVehicleInSupabase(vehicle);
    addToast({ type: 'success', title: 'Vehicle added', description: vehicle.vehicleNumber });
    return vehicle;
  };

  const updateVehicle = (id: string, data: Partial<Vehicle>) => {
    setState((prev) => {
      const updated = prev.vehicles.map((v) => (v.id === id ? { ...v, ...data } : v));
      const target = updated.find((v) => v.id === id);
      if (target) upsertVehicleInSupabase(target);
      return { ...prev, vehicles: updated };
    });
    addToast({ type: 'success', title: 'Vehicle updated' });
  };

  const deleteVehicle = (id: string): boolean => {
    const used =
      state.inwardTransactions.some((t) => t.vehicleId === id) ||
      state.outwardTransactions.some((o) => o.vehicleId === id) ||
      state.vehicleExpenses.some((e) => e.vehicleId === id);
    if (used) {
      addToast({
        type: 'error',
        title: 'Cannot delete vehicle',
        description: 'Vehicle has linked trips or expense entries.',
      });
      return false;
    }
    setState((prev) => ({ ...prev, vehicles: prev.vehicles.filter((v) => v.id !== id) }));
    deleteRecordFromSupabase('vehicles', id);
    addToast({ type: 'success', title: 'Vehicle deleted' });
    return true;
  };

  const addVehicleExpense = (data: Omit<VehicleExpense, 'id' | 'financialYear'>) => {
    const exp: VehicleExpense = {
      ...data,
      id: generateId('vexp'),
      financialYear: getFinancialYear(data.date),
    };
    setState((prev) => ({ ...prev, vehicleExpenses: [exp, ...prev.vehicleExpenses] }));
    upsertVehicleExpenseInSupabase(exp);
    addToast({ type: 'success', title: 'Vehicle expense recorded' });
  };

  const updateVehicleExpense = (id: string, data: Partial<VehicleExpense>) => {
    setState((prev) => {
      const updated = prev.vehicleExpenses.map((e) => (e.id === id ? { ...e, ...data } : e));
      const target = updated.find((e) => e.id === id);
      if (target) upsertVehicleExpenseInSupabase(target);
      return { ...prev, vehicleExpenses: updated };
    });
    addToast({ type: 'success', title: 'Vehicle expense updated' });
  };

  const deleteVehicleExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      vehicleExpenses: prev.vehicleExpenses.filter((e) => e.id !== id),
    }));
    deleteRecordFromSupabase('vehicle_expenses', id);
    addToast({ type: 'success', title: 'Vehicle expense deleted' });
  };

  // ---------------- STOCK ADJUSTMENT ----------------
  const addStockAdjustment = (data: Omit<StockAdjustment, 'id' | 'adjustmentNumber'>): boolean => {
    if (data.direction === 'Deduct') {
      if (data.itemType === 'RawMaterial') {
        const s = getRawMaterialStock(state, data.itemId);
        if ((s?.availableStockKg ?? 0) < data.quantityNormalized) {
          addToast({ type: 'error', title: 'Insufficient raw material stock for deduction' });
          return false;
        }
      } else {
        const s = getProductStock(state, data.itemId);
        if ((s?.availableStock ?? 0) < data.quantityNormalized) {
          addToast({ type: 'error', title: 'Insufficient product stock for deduction' });
          return false;
        }
      }
    }
    const adj: StockAdjustment = {
      ...data,
      id: generateId('sadj'),
      adjustmentNumber: `STK-${String(state.stockAdjustments.length + 1).padStart(4, '0')}`,
    };
    setState((prev) => ({ ...prev, stockAdjustments: [adj, ...prev.stockAdjustments] }));
    addToast({ type: 'success', title: 'Stock adjustment recorded' });
    return true;
  };

  // ---------------- UNIFIED ITEM INWARD-OUTWARD (TRIP VOUCHER) ----------------
  const saveUnifiedItemInwardOutward = (payload: UnifiedItemInwardOutwardPayload): boolean => {
    let inwardSuccess = true;
    let outwardSuccess = true;

    // 1. Process Inward
    if (payload.hasInward && payload.inwardPartyId && payload.inwardRawMaterialId && (payload.inwardQuantity || 0) > 0) {
      const q = Number(payload.inwardQuantity) || 0;
      const rate = Number(payload.inwardPurchaseRate) || 0;
      const loading = Number(payload.inwardLoading) || 0;
      const unit = payload.inwardUnit || 'TON';
      const inwDate = payload.inwardDate || getTodayISO();

      const inwPayload: InwardFormPayload = {
        date: inwDate,
        partyId: payload.inwardPartyId,
        rawMaterialId: payload.inwardRawMaterialId,
        quantity: q,
        unit,
        purchaseRate: rate,
        rateUnit: unit === 'TON' ? 'Per TON' : 'Per KG',
        discount: 0,
        freightCharges: loading,
        taxPercent: 0,
        gstMode: 'NONE',
        paymentDueDate: inwDate,
        vehicleType: payload.vehicleId ? 'Own' : 'Hired',
        vehicleId: payload.vehicleId || null,
        vehicleNumber: payload.gadiNum.trim(),
        driverName: payload.driverName.trim(),
        challanNumber: payload.inwardSlipNo?.trim() || '',
        factoryDeliveryAddress: state.settings.defaultFactoryAddress || '',
        deliveryPerson: payload.driverName.trim(),
        remarks: `Trip: ${payload.tripNo}${payload.inwardSlipNo ? ` | Slip: ${payload.inwardSlipNo}` : ''}`,
        tripNo: payload.tripNo,
        bookNo: payload.bookNo,
        inwardSlipNo: payload.inwardSlipNo?.trim() || '',
        loadingCharges: loading,
        initialAmountPaid: payload.inwardPaymentMode ? (unit === 'TON' ? q * rate + loading : (q / 1000) * rate + loading) : undefined,
        initialPaymentMode: payload.inwardPaymentMode || 'Cash',
      };

      if (payload.inwardExistingId) {
        inwardSuccess = updateInwardAndPurchase(payload.inwardExistingId, inwPayload);
      } else {
        inwardSuccess = createInwardAndPurchase(inwPayload);
      }
    } else if (!payload.hasInward && payload.inwardExistingId) {
      deleteInwardAndPurchase(payload.inwardExistingId);
    }

    if (!inwardSuccess) return false;

    // 2. Process Outward
    if (payload.hasOutward && payload.outwardPartyId && payload.outwardProductId && (payload.outwardQuantity || 0) > 0) {
      const q = Number(payload.outwardQuantity) || 0;
      const rate = Number(payload.outwardSellingRate) || 0;
      const outDate = payload.outwardDate || getTodayISO();
      const product = state.products.find((p) => p.id === payload.outwardProductId);

      const outPayload: OutwardFormPayload = {
        date: outDate,
        partyId: payload.outwardPartyId,
        deliveryAddressId: null,
        productId: payload.outwardProductId,
        quantity: q,
        unit: payload.outwardUnit || product?.unit || 'PCS',
        sellingRate: rate,
        rateUnit: 'Per Brick',
        discount: 0,
        additionalCharges: 0,
        taxPercent: 0,
        gstMode: 'NONE',
        paymentDueDate: outDate,
        vehicleType: payload.vehicleId ? 'Own' : 'Hired',
        vehicleId: payload.vehicleId || null,
        vehicleNumber: payload.gadiNum.trim(),
        driverName: payload.driverName.trim(),
        challanNumber: payload.outwardSlipNo?.trim() || '',
        deliveryPerson: payload.driverName.trim(),
        remarks: payload.outwardRemarks?.trim() || `Trip: ${payload.tripNo}${payload.outwardSlipNo ? ` | Slip: ${payload.outwardSlipNo}` : ''}`,
        tripNo: payload.tripNo,
        bookNo: payload.bookNo,
        outwardSlipNo: payload.outwardSlipNo?.trim() || '',
        initialAmountReceived: payload.outwardPaymentMode ? q * rate : undefined,
        initialPaymentMode: payload.outwardPaymentMode || 'Cash',
      };

      if (payload.outwardExistingId) {
        outwardSuccess = updateOutwardAndInvoice(payload.outwardExistingId, outPayload);
      } else {
        outwardSuccess = createOutwardAndInvoice(outPayload);
      }
    } else if (!payload.hasOutward && payload.outwardExistingId) {
      deleteOutwardAndInvoice(payload.outwardExistingId);
    }

    if (!outwardSuccess) return false;

    // 3. Process Trip Expenses
    if (payload.expenses && payload.expenses.length > 0) {
      const date = payload.inwardDate || payload.outwardDate || getTodayISO();
      const vehicleId = payload.vehicleId || state.vehicles.find((v) => v.vehicleNumber.toLowerCase() === payload.gadiNum.trim().toLowerCase())?.id || '';

      if (vehicleId) {
        payload.expenses.forEach((exp) => {
          if (exp.amount > 0) {
            const newExp: VehicleExpense = {
              id: generateId('vexp'),
              date,
              financialYear: getFinancialYear(date),
              vehicleId,
              category: (exp.expenseDetail as any) || 'Other',
              description: `Trip #${payload.tripNo}: ${exp.expenseDetail}`,
              amount: Number(exp.amount),
              remarks: `${exp.partyName ? `Party: ${exp.partyName} | ` : ''}${exp.remark || ''} (Trip #${payload.tripNo})`,
            };
            setState((prev) => ({ ...prev, vehicleExpenses: [newExp, ...prev.vehicleExpenses] }));
            upsertVehicleExpenseInSupabase(newExp);
          }
        });
      }
    }

    // 4. Record/Update Trip Voucher
    const totalExp = (payload.expenses || []).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const voucher: TripVoucher = {
      id: generateId('trip'),
      tripNo: payload.tripNo,
      bookNo: payload.bookNo,
      date: payload.inwardDate || payload.outwardDate || getTodayISO(),
      gadiNum: payload.gadiNum.trim(),
      vehicleId: payload.vehicleId || null,
      driverName: payload.driverName.trim(),
      inwardSlipNo: payload.inwardSlipNo || '',
      outwardSlipNo: payload.outwardSlipNo || '',
      expenses: (payload.expenses || []).map((e, idx) => ({
        id: e.id || `exp-${idx}-${Date.now()}`,
        expenseDetail: e.expenseDetail,
        amount: Number(e.amount) || 0,
        remark: e.remark || '',
        partyName: e.partyName || '',
        paymentMode: e.paymentMode || 'Cash',
      })),
      totalExpenses: totalExp,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      tripVouchers: [voucher, ...prev.tripVouchers.filter((t) => t.tripNo !== payload.tripNo)],
    }));

    addToast({
      type: 'success',
      title: 'Item Inward-Outward Saved',
      description: `Trip #${payload.tripNo} (${payload.bookNo}) recorded successfully`,
    });
    return true;
  };

  const deleteUnifiedTrip = (tripNo: number, inwardId?: string, outwardId?: string): boolean => {
    if (inwardId) {
      deleteInwardAndPurchase(inwardId);
    }
    if (outwardId) {
      deleteOutwardAndInvoice(outwardId);
    }
    setState((prev) => ({
      ...prev,
      tripVouchers: prev.tripVouchers.filter((t) => t.tripNo !== tripNo),
      vehicleExpenses: prev.vehicleExpenses.filter((e) => !e.description.includes(`Trip #${tripNo}`)),
    }));
    addToast({ type: 'success', title: 'Trip Deleted', description: `Trip #${tripNo} removed.` });
    return true;
  };

  // ---------------- SETTINGS ----------------
  const updateSettings = (data: Partial<BusinessSettings>) => {
    setState((prev) => {
      const updated = { ...prev.settings, ...data };
      upsertSettingsInSupabase(updated);
      return { ...prev, settings: updated };
    });
    addToast({ type: 'success', title: 'Settings saved' });
  };

  const addPaymentMode = useCallback(
    (mode: string) => {
      const trimmed = mode.trim();
      if (!trimmed) return;
      setState((prev) => {
        const existing = prev.settings.paymentModes || ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other'];
        if (existing.some((m) => m.toLowerCase() === trimmed.toLowerCase())) {
          return prev;
        }
        const updatedModes = [...existing, trimmed];
        const updatedSettings = { ...prev.settings, paymentModes: updatedModes };
        upsertSettingsInSupabase(updatedSettings);
        return { ...prev, settings: updatedSettings };
      });
      addToast({ type: 'success', title: 'Payment mode added', description: trimmed });
    },
    [addToast]
  );

  return (
    <ERPContext.Provider
      value={{
        state,
        toasts,
        addToast,
        dismissToast,
        confirmOptions,
        requestConfirm,
        closeConfirm,
        resetDemoData,
        clearAllData,
        addCompany,
        updateCompany,
        deleteCompany,
        addParty,
        updateParty,
        deleteParty,
        addAddress,
        updateAddress,
        deleteAddress,
        setDefaultAddress,
        addRawMaterial,
        updateRawMaterial,
        deleteRawMaterial,
        addProduct,
        updateProduct,
        deleteProduct,
        createInwardAndPurchase,
        updateInwardAndPurchase,
        deleteInwardAndPurchase,
        createProduction,
        updateProduction,
        deleteProduction,
        createOutwardAndInvoice,
        updateOutwardAndInvoice,
        deleteOutwardAndInvoice,
        createCustomerPayment,
        updateCustomerPayment,
        deleteCustomerPayment,
        createSupplierPayment,
        updateSupplierPayment,
        deleteSupplierPayment,
        createAdjustment,
        deleteAdjustment,
        addVehicle,
        updateVehicle,
        deleteVehicle,
        addVehicleExpense,
        updateVehicleExpense,
        deleteVehicleExpense,
        addStockAdjustment,
        saveUnifiedItemInwardOutward,
        deleteUnifiedTrip,
        updateSettings,
        addPaymentMode,
      }}
    >
      {children}
    </ERPContext.Provider>
  );
};

export function useERP(): ERPContextValue {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within ERPProvider');
  return ctx;
}
