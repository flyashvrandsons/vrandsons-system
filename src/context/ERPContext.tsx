import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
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
  Vehicle,
  VehicleExpense,
  VehicleType,
  Machine,
  MachineryCost,
  Driver,
  TripExpenseTopic,
  TripEntry,
  TripExpenseLine,
  WeightUnit,
} from '../types/erp';
import { createDemoERPState, createEmptyERPState, DEFAULT_TRIP_EXPENSE_TOPICS } from '../data/demoData';
import {
  addDaysISO,
  formatINR,
  generateId,
  getFinancialYear,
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
  setSupabaseErrorHandler,
  syncAllLocalStateToSupabase,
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
  upsertMachineInSupabase,
  upsertMachineryCostInSupabase,
  upsertDriverInSupabase,
  upsertTripExpenseTopicInSupabase,
  upsertTripEntryInSupabase,
  upsertAdjustmentInSupabase,
  upsertStockAdjustmentInSupabase,
  upsertSettingsInSupabase,
  deleteRecordFromSupabase,
} from '../services/supabaseService';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const STORAGE_KEY = 'ankur_brick_erp_clean_v1';

function nextSimpleCode(prefix: string, existingCodes: string[], pad: number): string {
  let max = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  for (const code of existingCodes) {
    const m = code.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${String(max + 1).padStart(pad, '0')}`;
}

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
  remarks?: string;
  // Optional initial receipt on creation
  initialAmountReceived?: number;
  initialPaymentMode?: PaymentMode;
  initialPaymentRef?: string;
}

export interface TripFormPayload {
  bookNo: string;
  tripNo?: number;
  inwardSlipNo: string;
  outwardSlipNo: string;
  vehicleId: string | null;
  vehicleNumber: string;
  driverId: string | null;
  driverName: string;
  supplierPartyId: string;
  inwardDate: string;
  itemId: string;
  unit: string;
  quantity: number;
  inwardRate: number;
  loadingCharges: number;
  inwardPaymentMode: PaymentMode;
  customerPartyId: string;
  outwardDate: string;
  outwardRate: number;
  outwardPaymentMode: PaymentMode;
  outwardRemarks?: string;
  expenses: Array<{
    id?: string;
    lineNo: number;
    expenseTopic: string;
    amount: number;
    remark?: string;
    partyId: string | null;
    paymentMode: PaymentMode;
  }>;
}

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export type DbSyncStatus = 'syncing' | 'synced' | 'error' | 'offline';

interface ERPContextValue {
  state: ERPState;
  syncStatus: DbSyncStatus;
  lastSyncedAt: string | null;
  machinerySchemaReady: boolean;
  tripsSchemaReady: boolean;
  refreshFromDatabase: (showToast?: boolean) => Promise<void>;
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
  // Machinery & Costs
  addMachine: (data: Omit<Machine, 'id' | 'machineCode'>) => Machine | null;
  updateMachine: (id: string, data: Partial<Machine>) => boolean;
  deleteMachine: (id: string) => boolean;
  addMachineryCost: (data: Omit<MachineryCost, 'id' | 'financialYear'>) => boolean;
  updateMachineryCost: (id: string, data: Partial<MachineryCost>) => boolean;
  deleteMachineryCost: (id: string) => void;
  // Drivers, Topics, Units & Unified Item Inward-Outward Trips
  ensureSelfParty: () => Party;
  addDriver: (data: Omit<Driver, 'id' | 'driverCode'>) => Driver | null;
  deleteDriver: (id: string) => void;
  addTripExpenseTopic: (name: string) => TripExpenseTopic | null;
  addItemUnit: (unit: string) => void;
  getNextTripNo: (bookNo: string) => number;
  createTripEntry: (payload: TripFormPayload) => boolean;
  updateTripEntry: (tripId: string, payload: TripFormPayload) => boolean;
  deleteTripEntry: (tripId: string) => boolean;
  // Stock adjustments
  addStockAdjustment: (data: Omit<StockAdjustment, 'id' | 'adjustmentNumber'>) => boolean;
  // Settings & Configurations
  updateSettings: (data: Partial<BusinessSettings>) => void;
  addPaymentMode: (mode: string) => void;
}

const ERPContext = createContext<ERPContextValue | null>(null);

function loadInitialState(): ERPState {
  if (isSupabaseConfigured) {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage cleanup errors
    }
    return createEmptyERPState();
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ERPState;
      if (parsed && Array.isArray(parsed.parties) && parsed.settings) {
        return {
          ...parsed,
          machines: Array.isArray(parsed.machines) ? parsed.machines : [],
          machineryCosts: Array.isArray(parsed.machineryCosts) ? parsed.machineryCosts : [],
        };
      }
    }
  } catch {
    // fallback to empty state
  }
  return createEmptyERPState();
}

export const ERPProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ERPState>(loadInitialState);
  const [syncStatus, setSyncStatus] = useState<DbSyncStatus>(
    isSupabaseConfigured ? 'syncing' : 'offline'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [machinerySchemaReady, setMachinerySchemaReady] = useState<boolean>(true);
  const [tripsSchemaReady, setTripsSchemaReady] = useState<boolean>(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmOptions, setConfirmOptions] = useState<ConfirmDialogOptions | null>(null);

  const inFlightWritesRef = useRef(0);
  const lastMutationAtRef = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (isSupabaseConfigured) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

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

  // Wire global Supabase error alerts so DB failures are never silent
  useEffect(() => {
    setSupabaseErrorHandler((operation, message) => {
      setSyncStatus('error');
      addToast({
        type: 'error',
        title: `Database Error (${operation})`,
        description: message,
      });
    });
    return () => setSupabaseErrorHandler(null);
  }, [addToast]);

  const trackWrite = useCallback(<T,>(promise: Promise<T>): Promise<T> => {
    inFlightWritesRef.current += 1;
    setSyncStatus('syncing');
    return promise
      .then((res) => {
        setSyncStatus((prev) => (prev === 'error' ? 'error' : 'synced'));
        setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        return res;
      })
      .finally(() => {
        inFlightWritesRef.current = Math.max(0, inFlightWritesRef.current - 1);
        lastMutationAtRef.current = Date.now();
      });
  }, []);

  const refreshFromDatabase = useCallback(
    async (showToast = false) => {
      if (!isSupabaseConfigured) {
        setSyncStatus('offline');
        return;
      }
      // Avoid overwriting optimistic local updates while a write just started/finished
      if (!showToast && (inFlightWritesRef.current > 0 || Date.now() - lastMutationAtRef.current < 2000)) {
        return;
      }
      // Never churn UI/background state while user is actively focused inside a form field
      if (!showToast && typeof document !== 'undefined') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
          return;
        }
      }

      if (showToast) {
        setSyncStatus('syncing');
      }
      const remote = await loadERPStateFromSupabase();
      if (!remote) {
        setSyncStatus('error');
        return;
      }

      setMachinerySchemaReady((prev) => {
        const nextReady = !remote.machineryTablesMissing;
        return prev === nextReady ? prev : nextReady;
      });
      setTripsSchemaReady((prev) => {
        const nextReady = !remote.tripsTablesMissing;
        return prev === nextReady ? prev : nextReady;
      });

      let stateChanged = false;
      setState((prev) => {
        const nextSettings = remote.partial.settings
          ? { ...prev.settings, ...remote.partial.settings }
          : prev.settings;
        const mergedSettings =
          JSON.stringify(prev.settings) === JSON.stringify(nextSettings)
            ? prev.settings
            : nextSettings;

        const next: ERPState = {
          ...prev,
          ...remote.partial,
          machines: remote.machineryTablesMissing ? prev.machines : remote.partial.machines || [],
          machineryCosts: remote.machineryTablesMissing ? prev.machineryCosts : remote.partial.machineryCosts || [],
          drivers: remote.tripsTablesMissing ? prev.drivers : remote.partial.drivers || [],
          tripExpenseTopics: remote.tripsTablesMissing
            ? prev.tripExpenseTopics
            : remote.partial.tripExpenseTopics && remote.partial.tripExpenseTopics.length > 0
            ? remote.partial.tripExpenseTopics
            : prev.tripExpenseTopics || DEFAULT_TRIP_EXPENSE_TOPICS,
          tripEntries: remote.tripsTablesMissing ? prev.tripEntries : remote.partial.tripEntries || [],
          settings: mergedSettings,
        };
        try {
          if (JSON.stringify(prev) === JSON.stringify(next)) {
            return prev;
          }
        } catch {
          // fallback to returning next
        }
        stateChanged = true;
        return next;
      });

      setSyncStatus((prev) => (prev === 'synced' ? prev : 'synced'));
      if (showToast || stateChanged) {
        setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
      if (showToast) {
        addToast({ type: 'info', title: 'Synced with database', description: 'Latest records loaded.' });
      }
    },
    [addToast]
  );

  // Initial load strictly from Supabase DB (no automatic localStorage persistence)
  useEffect(() => {
    let cancelled = false;

    async function initFromSupabase() {
      if (!isSupabaseConfigured) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      const remote = await loadERPStateFromSupabase();
      if (cancelled) return;

      if (!remote) {
        setSyncStatus('error');
        return;
      }

      setMachinerySchemaReady(!remote.machineryTablesMissing);
      setTripsSchemaReady(!remote.tripsTablesMissing);

      setState((prev) => ({
        ...prev,
        ...remote.partial,
        machines: remote.machineryTablesMissing ? [] : remote.partial.machines || [],
        machineryCosts: remote.machineryTablesMissing ? [] : remote.partial.machineryCosts || [],
        drivers: remote.tripsTablesMissing ? [] : remote.partial.drivers || [],
        tripExpenseTopics:
          !remote.tripsTablesMissing && remote.partial.tripExpenseTopics && remote.partial.tripExpenseTopics.length > 0
            ? remote.partial.tripExpenseTopics
            : DEFAULT_TRIP_EXPENSE_TOPICS,
        tripEntries: remote.tripsTablesMissing ? [] : remote.partial.tripEntries || [],
        settings: remote.partial.settings
          ? { ...prev.settings, ...remote.partial.settings }
          : prev.settings,
      }));

      setSyncStatus('synced');
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }

    initFromSupabase();

    // Multi-device synchronization: refresh on tab focus, visibility, periodic poll, and Realtime events
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshFromDatabase(false);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshFromDatabase(false);
      }
    }, 15000);

    let debounceTimer: number | null = null;
    const channel = isSupabaseConfigured
      ? supabase
          .channel('erp-db-sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public' },
            () => {
              if (inFlightWritesRef.current > 0 || Date.now() - lastMutationAtRef.current < 2000) {
                return;
              }
              if (debounceTimer) window.clearTimeout(debounceTimer);
              debounceTimer = window.setTimeout(() => {
                void refreshFromDatabase(false);
              }, 700);
            }
          )
          .subscribe()
      : null;

    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(pollTimer);
      if (debounceTimer) window.clearTimeout(debounceTimer);
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [addToast, refreshFromDatabase]);

  const requestConfirm = useCallback((options: ConfirmDialogOptions) => {
    setConfirmOptions(options);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmOptions(null);
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createDemoERPState();
    setState(fresh);
    void trackWrite(syncAllLocalStateToSupabase(fresh));
    addToast({ type: 'info', title: 'Demo data restored', description: 'All Gujarat sample ERP records reloaded & synced.' });
  }, [addToast, trackWrite]);

  const clearAllData = useCallback(() => {
    const empty = createEmptyERPState();
    setState(empty);
    addToast({ type: 'info', title: 'Local view cleared', description: 'Use Refresh Database to reload shared DB records.' });
  }, [addToast]);

  // ---------------- COMPANIES ----------------
  const addCompany = (data: Omit<Company, 'id' | 'companyCode' | 'createdAt'>): Company => {
    const code = nextSimpleCode('CMP', state.companies.map((c) => c.companyCode), 3);
    const company: Company = {
      ...data,
      id: generateId('comp'),
      companyCode: code,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, companies: [company, ...prev.companies] }));
    void trackWrite(upsertCompanyInSupabase(company));
    addToast({ type: 'success', title: 'Company added', description: company.name });
    return company;
  };

  const updateCompany = (id: string, data: Partial<Company>) => {
    setState((prev) => {
      const updated = prev.companies.map((c) => (c.id === id ? { ...c, ...data } : c));
      const target = updated.find((c) => c.id === id);
      if (target) void trackWrite(upsertCompanyInSupabase(target));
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
    void trackWrite(deleteRecordFromSupabase('companies', id));
    addToast({ type: 'success', title: 'Company deleted' });
    return true;
  };

  // ---------------- PARTIES & ADDRESSES ----------------
  const addParty = (data: Omit<Party, 'id' | 'partyCode' | 'createdAt'>): Party => {
    const partyPrefix = state.settings.partyPrefix || 'PRT';
    const partyCode = nextSimpleCode(partyPrefix, state.parties.map((p) => p.partyCode), 4);
    const party: Party = {
      ...data,
      id: generateId('party'),
      partyCode,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, parties: [party, ...prev.parties] }));
    void trackWrite(upsertPartyInSupabase(party));
    addToast({ type: 'success', title: 'Party saved', description: `${party.partyName} (${party.type})` });
    return party;
  };

  const updateParty = (id: string, data: Partial<Party>) => {
    setState((prev) => {
      const updated = prev.parties.map((p) => (p.id === id ? { ...p, ...data } : p));
      const target = updated.find((p) => p.id === id);
      if (target) void trackWrite(upsertPartyInSupabase(target));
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
      state.adjustments.some((a) => a.partyId === id) ||
      (state.tripEntries || []).some((t) => t.supplierPartyId === id || t.customerPartyId === id);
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
    void trackWrite(deleteRecordFromSupabase('parties', id));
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
      if (shouldBeDefault) {
        updated
          .filter((a) => a.partyId === data.partyId)
          .forEach((a) => void trackWrite(upsertPartyAddressInSupabase(a)));
      }
      return {
        ...prev,
        partyAddresses: [finalAddr, ...updated],
      };
    });
    void trackWrite(upsertPartyAddressInSupabase(finalAddr));
    addToast({ type: 'success', title: 'Address added' });
    return finalAddr;
  };

  const updateAddress = (id: string, data: Partial<PartyAddress>) => {
    setState((prev) => {
      const target = prev.partyAddresses.find((a) => a.id === id);
      if (!target) return prev;
      const nextAddresses = prev.partyAddresses.map((a) => {
        if (a.id === id) return { ...a, ...data };
        if (data.isDefault && a.partyId === target.partyId) return { ...a, isDefault: false };
        return a;
      });
      nextAddresses
        .filter((a) => a.id === id || (data.isDefault && a.partyId === target.partyId))
        .forEach((a) => void trackWrite(upsertPartyAddressInSupabase(a)));
      return {
        ...prev,
        partyAddresses: nextAddresses,
      };
    });
    addToast({ type: 'success', title: 'Address updated' });
  };

  const deleteAddress = (id: string) => {
    setState((prev) => ({
      ...prev,
      partyAddresses: prev.partyAddresses.filter((a) => a.id !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('party_addresses', id));
    addToast({ type: 'success', title: 'Address removed' });
  };

  const setDefaultAddress = (partyId: string, addressId: string) => {
    setState((prev) => {
      const nextAddresses = prev.partyAddresses.map((a) =>
        a.partyId === partyId ? { ...a, isDefault: a.id === addressId } : a
      );
      nextAddresses
        .filter((a) => a.partyId === partyId)
        .forEach((a) => void trackWrite(upsertPartyAddressInSupabase(a)));
      return {
        ...prev,
        partyAddresses: nextAddresses,
      };
    });
    addToast({ type: 'success', title: 'Default address updated' });
  };

  // ---------------- RAW MATERIALS & PRODUCTS ----------------
  const addRawMaterial = (data: Omit<RawMaterial, 'id'>): RawMaterial => {
    const item: RawMaterial = { ...data, id: generateId('rm') };
    setState((prev) => ({ ...prev, rawMaterials: [...prev.rawMaterials, item] }));
    void trackWrite(upsertRawMaterialInSupabase(item));
    addToast({ type: 'success', title: 'Raw material added', description: item.name });
    return item;
  };

  const updateRawMaterial = (id: string, data: Partial<RawMaterial>) => {
    setState((prev) => {
      const updated = prev.rawMaterials.map((m) => (m.id === id ? { ...m, ...data } : m));
      const target = updated.find((m) => m.id === id);
      if (target) void trackWrite(upsertRawMaterialInSupabase(target));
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
    void trackWrite(deleteRecordFromSupabase('raw_materials', id));
    addToast({ type: 'success', title: 'Raw material deleted' });
    return true;
  };

  const addProduct = (data: Omit<Product, 'id'>): Product => {
    const item: Product = { ...data, id: generateId('prd') };
    setState((prev) => ({ ...prev, products: [...prev.products, item] }));
    void trackWrite(upsertProductInSupabase(item));
    addToast({ type: 'success', title: 'Product added', description: item.name });
    return item;
  };

  const updateProduct = (id: string, data: Partial<Product>) => {
    setState((prev) => {
      const updated = prev.products.map((p) => (p.id === id ? { ...p, ...data } : p));
      const target = updated.find((p) => p.id === id);
      if (target) void trackWrite(upsertProductInSupabase(target));
      return { ...prev, products: updated };
    });
    addToast({ type: 'success', title: 'Product updated' });
  };

  const deleteProduct = (id: string): boolean => {
    const used =
      state.productionTransactions.some((p) => p.productId === id) ||
      state.outwardTransactions.some((o) => o.productId === id) ||
      state.inwardTransactions.some((i) => i.rawMaterialId === id) ||
      (state.tripEntries || []).some((t) => t.itemId === id);
    if (used) {
      addToast({
        type: 'error',
        title: 'Cannot delete item',
        description: 'Item is referenced in trips, production, purchase or sales records.',
      });
      return false;
    }
    setState((prev) => ({ ...prev, products: prev.products.filter((p) => p.id !== id) }));
    void trackWrite(deleteRecordFromSupabase('products', id));
    void deleteRecordFromSupabase('raw_materials', id);
    addToast({ type: 'success', title: 'Item deleted' });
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
    void trackWrite(
      upsertInwardAndBillInSupabase(inward, bill).then(() => {
        if (newPayment) return upsertSupplierPaymentInSupabase(newPayment);
      })
    );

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

    const updatedInward: InwardTransaction = {
      ...existing,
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
      remarks: payload.remarks,
    };

    const updatedBill: PurchaseBill = {
      ...existingBill,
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

    setState((prev) => ({
      ...prev,
      inwardTransactions: prev.inwardTransactions.map((i) => (i.id === inwardId ? updatedInward : i)),
      purchaseBills: prev.purchaseBills.map((b) => (b.id === existingBill.id ? updatedBill : b)),
    }));
    void trackWrite(upsertInwardAndBillInSupabase(updatedInward, updatedBill));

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
    void trackWrite(deleteRecordFromSupabase('inward_transactions', inwardId));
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
    void trackWrite(upsertProductionInSupabase(prod));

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
    const updatedProd: ProductionTransaction = {
      ...existing,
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
    };
    setState((prev) => ({
      ...prev,
      productionTransactions: prev.productionTransactions.map((p) => (p.id === id ? updatedProd : p)),
    }));
    void trackWrite(upsertProductionInSupabase(updatedProd));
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
    void trackWrite(deleteRecordFromSupabase('production_transactions', id));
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
    void trackWrite(
      upsertOutwardAndInvoiceInSupabase(outward, invoice).then(() => {
        if (newReceipt) return upsertCustomerPaymentInSupabase(newReceipt);
      })
    );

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

    const updatedOutward: OutwardTransaction = {
      ...existing,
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
      remarks: payload.remarks,
    };

    const updatedInvoice: SalesInvoice = {
      ...existingInv,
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

    setState((prev) => ({
      ...prev,
      outwardTransactions: prev.outwardTransactions.map((o) => (o.id === outwardId ? updatedOutward : o)),
      salesInvoices: prev.salesInvoices.map((i) => (i.id === existingInv.id ? updatedInvoice : i)),
    }));
    void trackWrite(upsertOutwardAndInvoiceInSupabase(updatedOutward, updatedInvoice));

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
    void trackWrite(deleteRecordFromSupabase('outward_transactions', outwardId));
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
    void trackWrite(upsertCustomerPaymentInSupabase(payment));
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
    void trackWrite(upsertCustomerPaymentInSupabase(merged));
    addToast({ type: 'success', title: 'Customer receipt updated' });
    return true;
  };

  const deleteCustomerPayment = (id: string) => {
    setState((prev) => ({
      ...prev,
      customerPayments: prev.customerPayments.filter((p) => p.id !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('customer_payments', id));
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
    void trackWrite(upsertSupplierPaymentInSupabase(payment));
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
    void trackWrite(upsertSupplierPaymentInSupabase(merged));
    addToast({ type: 'success', title: 'Supplier payment updated' });
    return true;
  };

  const deleteSupplierPayment = (id: string) => {
    setState((prev) => ({
      ...prev,
      supplierPayments: prev.supplierPayments.filter((p) => p.id !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('supplier_payments', id));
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
    void trackWrite(upsertAdjustmentInSupabase(note));
    addToast({ type: 'success', title: `${data.type} recorded`, description: adjustmentNumber });
    return true;
  };

  const deleteAdjustment = (id: string) => {
    setState((prev) => ({ ...prev, adjustments: prev.adjustments.filter((a) => a.id !== id) }));
    void trackWrite(deleteRecordFromSupabase('adjustment_notes', id));
    addToast({ type: 'success', title: 'Adjustment note deleted' });
  };

  // ---------------- VEHICLES & EXPENSES ----------------
  const addVehicle = (data: Omit<Vehicle, 'id' | 'vehicleCode'>): Vehicle => {
    const vehicle: Vehicle = {
      ...data,
      id: generateId('veh'),
      vehicleCode: nextSimpleCode('VEH', state.vehicles.map((v) => v.vehicleCode), 3),
    };
    setState((prev) => ({ ...prev, vehicles: [...prev.vehicles, vehicle] }));
    void trackWrite(upsertVehicleInSupabase(vehicle));
    addToast({ type: 'success', title: 'Vehicle added', description: vehicle.vehicleNumber });
    return vehicle;
  };

  const updateVehicle = (id: string, data: Partial<Vehicle>) => {
    setState((prev) => {
      const updated = prev.vehicles.map((v) => (v.id === id ? { ...v, ...data } : v));
      const target = updated.find((v) => v.id === id);
      if (target) void trackWrite(upsertVehicleInSupabase(target));
      return { ...prev, vehicles: updated };
    });
    addToast({ type: 'success', title: 'Vehicle updated' });
  };

  const deleteVehicle = (id: string): boolean => {
    const used =
      state.inwardTransactions.some((t) => t.vehicleId === id) ||
      state.outwardTransactions.some((o) => o.vehicleId === id) ||
      state.vehicleExpenses.some((e) => e.vehicleId === id) ||
      (state.tripEntries || []).some((t) => t.vehicleId === id);
    if (used) {
      addToast({
        type: 'error',
        title: 'Cannot delete vehicle',
        description: 'Vehicle has linked trips or expense entries.',
      });
      return false;
    }
    setState((prev) => ({ ...prev, vehicles: prev.vehicles.filter((v) => v.id !== id) }));
    void trackWrite(deleteRecordFromSupabase('vehicles', id));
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
    void trackWrite(upsertVehicleExpenseInSupabase(exp));
    addToast({ type: 'success', title: 'Vehicle expense recorded' });
  };

  const updateVehicleExpense = (id: string, data: Partial<VehicleExpense>) => {
    setState((prev) => {
      const updated = prev.vehicleExpenses.map((e) => (e.id === id ? { ...e, ...data } : e));
      const target = updated.find((e) => e.id === id);
      if (target) void trackWrite(upsertVehicleExpenseInSupabase(target));
      return { ...prev, vehicleExpenses: updated };
    });
    addToast({ type: 'success', title: 'Vehicle expense updated' });
  };

  const deleteVehicleExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      vehicleExpenses: prev.vehicleExpenses.filter((e) => e.id !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('vehicle_expenses', id));
    addToast({ type: 'success', title: 'Vehicle expense deleted' });
  };

  // ---------------- MACHINERY & MAINTENANCE COSTS ----------------
  const addMachine = (data: Omit<Machine, 'id' | 'machineCode'>): Machine | null => {
    if (isSupabaseConfigured && !machinerySchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_machinery_migration.sql in Supabase SQL Editor first so entries save directly to DB.',
      });
      return null;
    }
    const machine: Machine = {
      ...data,
      id: generateId('mch'),
      machineCode: nextSimpleCode('MCH', (state.machines || []).map((m) => m.machineCode), 3),
    };
    setState((prev) => ({ ...prev, machines: [machine, ...(prev.machines || [])] }));
    void trackWrite(upsertMachineInSupabase(machine)).then((ok) => {
      if (!ok && isSupabaseConfigured) {
        setState((prev) => ({ ...prev, machines: (prev.machines || []).filter((m) => m.id !== machine.id) }));
      }
    });
    addToast({ type: 'success', title: 'Machine added', description: `${machine.machineCode} • ${machine.machineName}` });
    return machine;
  };

  const updateMachine = (id: string, data: Partial<Machine>): boolean => {
    if (isSupabaseConfigured && !machinerySchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_machinery_migration.sql in Supabase SQL Editor first.',
      });
      return false;
    }
    setState((prev) => {
      const updated = (prev.machines || []).map((m) => (m.id === id ? { ...m, ...data } : m));
      const target = updated.find((m) => m.id === id);
      if (target) void trackWrite(upsertMachineInSupabase(target));
      return { ...prev, machines: updated };
    });
    addToast({ type: 'success', title: 'Machine updated' });
    return true;
  };

  const deleteMachine = (id: string): boolean => {
    const used = (state.machineryCosts || []).some((c) => c.machineId === id);
    if (used) {
      addToast({
        type: 'error',
        title: 'Cannot delete machine',
        description: 'Delete linked maintenance / cost records first.',
      });
      return false;
    }
    setState((prev) => ({ ...prev, machines: (prev.machines || []).filter((m) => m.id !== id) }));
    void trackWrite(deleteRecordFromSupabase('machines', id));
    addToast({ type: 'success', title: 'Machine deleted' });
    return true;
  };

  const addMachineryCost = (data: Omit<MachineryCost, 'id' | 'financialYear'>): boolean => {
    if (isSupabaseConfigured && !machinerySchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_machinery_migration.sql in Supabase SQL Editor first so costs save directly to DB.',
      });
      return false;
    }
    const cost: MachineryCost = {
      ...data,
      id: generateId('mcst'),
      financialYear: getFinancialYear(data.date),
    };
    setState((prev) => ({ ...prev, machineryCosts: [cost, ...(prev.machineryCosts || [])] }));
    void trackWrite(upsertMachineryCostInSupabase(cost)).then((ok) => {
      if (!ok && isSupabaseConfigured) {
        setState((prev) => ({ ...prev, machineryCosts: (prev.machineryCosts || []).filter((c) => c.id !== cost.id) }));
      }
    });
    addToast({ type: 'success', title: 'Machinery cost saved' });
    return true;
  };

  const updateMachineryCost = (id: string, data: Partial<MachineryCost>): boolean => {
    if (isSupabaseConfigured && !machinerySchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_machinery_migration.sql in Supabase SQL Editor first.',
      });
      return false;
    }
    setState((prev) => {
      const updated = (prev.machineryCosts || []).map((c) =>
        c.id === id
          ? {
              ...c,
              ...data,
              financialYear: data.date ? getFinancialYear(data.date) : c.financialYear,
            }
          : c
      );
      const target = updated.find((c) => c.id === id);
      if (target) void trackWrite(upsertMachineryCostInSupabase(target));
      return { ...prev, machineryCosts: updated };
    });
    addToast({ type: 'success', title: 'Machinery cost updated' });
    return true;
  };

  const deleteMachineryCost = (id: string) => {
    setState((prev) => ({
      ...prev,
      machineryCosts: (prev.machineryCosts || []).filter((c) => c.id !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('machinery_costs', id));
    addToast({ type: 'success', title: 'Machinery cost deleted' });
  };

  // ---------------- DRIVERS, TOPICS, UNITS & UNIFIED TRIP INWARD-OUTWARD ----------------
  const ensureSelfParty = (): Party => {
    const existing = state.parties.find((p) => p.isSelf);
    if (existing) return existing;
    return addParty({
      type: 'Both',
      companyId: null,
      partyName: `${state.settings.businessName || 'Flyash Bricks'} (Self)`,
      contactPerson: 'Admin / Factory',
      mobile: state.settings.phone || '0000000000',
      city: state.settings.city || 'Bharuch',
      state: state.settings.state || 'Gujarat',
      pinCode: state.settings.pinCode || '',
      isSelf: true,
      remarks: 'Own factory / self account for factory stock inward & outward',
      status: 'Active',
    });
  };

  const addDriver = (data: Omit<Driver, 'id' | 'driverCode'>): Driver | null => {
    if (isSupabaseConfigured && !tripsSchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_complete_upgrade_migration.sql in Supabase SQL Editor first.',
      });
      return null;
    }
    const driver: Driver = {
      ...data,
      id: generateId('drv'),
      driverCode: nextSimpleCode('DRV', (state.drivers || []).map((d) => d.driverCode), 3),
    };
    setState((prev) => ({ ...prev, drivers: [...(prev.drivers || []), driver] }));
    void trackWrite(upsertDriverInSupabase(driver));
    addToast({ type: 'success', title: 'Driver added', description: driver.name });
    return driver;
  };

  const deleteDriver = (id: string) => {
    setState((prev) => ({
      ...prev,
      drivers: (prev.drivers || []).filter((d) => d.id !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('drivers', id));
    addToast({ type: 'success', title: 'Driver deleted' });
  };

  const addTripExpenseTopic = (name: string): TripExpenseTopic | null => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const existing = (state.tripExpenseTopics || []).find(
      (t) => t.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing;
    if (isSupabaseConfigured && !tripsSchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_complete_upgrade_migration.sql in Supabase SQL Editor first.',
      });
      return null;
    }
    const topic: TripExpenseTopic = { id: generateId('tet'), name: trimmed };
    setState((prev) => ({
      ...prev,
      tripExpenseTopics: [...(prev.tripExpenseTopics || []), topic].sort((a, b) => a.name.localeCompare(b.name)),
    }));
    void trackWrite(upsertTripExpenseTopicInSupabase(topic));
    addToast({ type: 'success', title: 'Expense topic added', description: trimmed });
    return topic;
  };

  const addItemUnit = useCallback(
    (unit: string) => {
      const trimmed = unit.trim().toUpperCase();
      if (!trimmed) return;
      setState((prev) => {
        const existing = prev.settings.productUnits || ['KG', 'TON', 'NOS', 'PCS', 'Bricks'];
        if (existing.some((u) => u.toLowerCase() === trimmed.toLowerCase())) {
          return prev;
        }
        const updatedSettings = {
          ...prev.settings,
          productUnits: [...existing, trimmed],
          materialUnits: [...(prev.settings.materialUnits || ['KG', 'TON']), trimmed],
        };
        void trackWrite(upsertSettingsInSupabase(updatedSettings));
        return { ...prev, settings: updatedSettings };
      });
      addToast({ type: 'success', title: 'Unit added', description: trimmed });
    },
    [addToast, trackWrite]
  );

  const getNextTripNo = useCallback(
    (bookNo: string): number => {
      const sameBook = (state.tripEntries || []).filter((t) => t.bookNo === bookNo);
      if (sameBook.length === 0) return 1;
      return Math.max(...sameBook.map((t) => t.tripNo || 0)) + 1;
    },
    [state.tripEntries]
  );

  const buildTripAccounting = (
    tripId: string,
    tripNo: number,
    payload: TripFormPayload,
    existingTrip?: TripEntry
  ) => {
    const fy = `FY ${payload.bookNo}`;
    const fyShort = payload.bookNo;
    const tripCode = `${payload.bookNo}/${String(tripNo).padStart(3, '0')}`;
    const supplier = state.parties.find((p) => p.id === payload.supplierPartyId);
    const customer = state.parties.find((p) => p.id === payload.customerPartyId);
    const item =
      state.products.find((p) => p.id === payload.itemId) ||
      state.rawMaterials.find((r) => r.id === payload.itemId);
    const itemName = item?.name || 'Item';

    const inwardTotal = round2((Number(payload.quantity) || 0) * (Number(payload.inwardRate) || 0) + (Number(payload.loadingCharges) || 0));
    const outwardTotal = round2((Number(payload.quantity) || 0) * (Number(payload.outwardRate) || 0));
    const totalExpense = round2((payload.expenses || []).reduce((s, e) => s + (Number(e.amount) || 0), 0));
    const veh = payload.vehicleId ? state.vehicles.find((v) => v.id === payload.vehicleId) : null;
    const normKg = toKg(Number(payload.quantity) || 0, payload.unit === 'TON' ? 'TON' : 'KG');

    const expenses: TripExpenseLine[] = (payload.expenses || []).map((ex, i) => ({
      id: ex.id || generateId('texp'),
      tripId,
      lineNo: i + 1,
      expenseTopic: ex.expenseTopic,
      amount: round2(Number(ex.amount) || 0),
      remark: ex.remark?.trim() || '',
      partyId: ex.partyId || null,
      paymentMode: ex.paymentMode || 'Cash',
    }));

    // 1. Purchase Bill + Inward Record (when supplier is NOT Self)
    let inwardTx: InwardTransaction | null = null;
    let purchaseBill: PurchaseBill | null = null;
    let autoSupplierPayment: SupplierPayment | null = null;

    if (supplier && !supplier.isSelf) {
      const inwardId = existingTrip?.inwardTxId || generateId('inw');
      const billId = existingTrip?.purchaseBillId || generateId('bill');
      const existingInw = existingTrip?.inwardTxId ? state.inwardTransactions.find((i) => i.id === existingTrip.inwardTxId) : null;
      const existingBill = existingTrip?.purchaseBillId ? state.purchaseBills.find((b) => b.id === existingTrip.purchaseBillId) : null;

      const inwardNumber =
        existingInw?.inwardNumber ||
        nextDocNumber(state.settings.inwardPrefix || 'INW', state.inwardTransactions.map((i) => i.inwardNumber), fyShort);
      const purchaseNumber =
        existingBill?.purchaseNumber ||
        nextDocNumber(state.settings.purchasePrefix || 'BILL', state.purchaseBills.map((b) => b.purchaseNumber), fyShort);

      const dueDate = addDaysISO(payload.inwardDate, state.settings.defaultPaymentTermsDays || 15);
      const slipOrTrip = payload.inwardSlipNo.trim() || `Trip-${tripCode}`;

      inwardTx = {
        id: inwardId,
        inwardNumber,
        purchaseBillId: billId,
        date: payload.inwardDate,
        financialYear: fy,
        partyId: supplier.id,
        companyId: supplier.companyId,
        rawMaterialId: payload.itemId,
        quantity: Number(payload.quantity),
        unit: payload.unit,
        normalizedKg: normKg,
        purchaseRate: Number(payload.inwardRate),
        rateUnit: payload.unit === 'KG' ? 'Per KG' : payload.unit === 'TON' ? 'Per TON' : 'Per Unit',
        subtotal: round2(Number(payload.quantity) * Number(payload.inwardRate)),
        discount: 0,
        freightCharges: Number(payload.loadingCharges) || 0,
        taxPercent: 0,
        taxAmount: 0,
        finalAmount: inwardTotal,
        paymentDueDate: dueDate,
        vehicleType: veh?.type || 'Own',
        vehicleId: payload.vehicleId,
        vehicleNumber: payload.vehicleNumber,
        driverName: payload.driverName,
        challanNumber: slipOrTrip,
        factoryDeliveryAddress: state.settings.defaultFactoryAddress || '',
        deliveryPerson: payload.driverName,
        remarks: `Trip #${tripCode} | To: ${customer?.partyName || ''}`,
        createdAt: existingInw?.createdAt || new Date().toISOString().slice(0, 10),
      };

      purchaseBill = {
        id: billId,
        purchaseNumber,
        inwardTransactionId: inwardId,
        date: payload.inwardDate,
        dueDate,
        financialYear: fy,
        partyId: supplier.id,
        companyId: supplier.companyId,
        rawMaterialId: payload.itemId,
        quantity: Number(payload.quantity),
        unit: payload.unit,
        normalizedKg: normKg,
        rate: Number(payload.inwardRate),
        rateUnit: payload.unit === 'KG' ? 'Per KG' : payload.unit === 'TON' ? 'Per TON' : 'Per Unit',
        subtotal: round2(Number(payload.quantity) * Number(payload.inwardRate)),
        discount: 0,
        freightCharges: Number(payload.loadingCharges) || 0,
        taxableAmount: inwardTotal,
        taxPercent: 0,
        gstMode: 'NONE',
        cgst: 0,
        sgst: 0,
        igst: 0,
        taxAmount: 0,
        roundOff: 0,
        finalAmount: inwardTotal,
        challanNumber: slipOrTrip,
        vehicleNumber: payload.vehicleNumber,
        remarks: `Trip #${tripCode}`,
      };

      const isPaidInward =
        payload.inwardPaymentMode &&
        !payload.inwardPaymentMode.toLowerCase().includes('credit') &&
        !payload.inwardPaymentMode.toLowerCase().includes('pending') &&
        !payload.inwardPaymentMode.toLowerCase().includes('unpaid');

      if (isPaidInward && inwardTotal > 0) {
        autoSupplierPayment = {
          id: generateId('spay'),
          paymentNumber: nextDocNumber(
            state.settings.paymentPrefix || 'PAY',
            state.supplierPayments.map((p) => p.paymentNumber),
            fyShort
          ),
          date: payload.inwardDate,
          financialYear: fy,
          partyId: supplier.id,
          amount: inwardTotal,
          paymentMode: payload.inwardPaymentMode,
          referenceNumber: slipOrTrip,
          isAdvance: false,
          allocations: [{ purchaseBillId: billId, amount: inwardTotal }],
          remarks: `Auto payment for Trip #${tripCode}`,
          createdAt: new Date().toISOString().slice(0, 10),
        };
      }
    }

    // 2. Sales Invoice + Outward Record (when customer is NOT Self)
    let outwardTx: OutwardTransaction | null = null;
    let salesInvoice: SalesInvoice | null = null;
    let autoCustomerPayment: CustomerPayment | null = null;

    if (customer && !customer.isSelf) {
      const outwardId = existingTrip?.outwardTxId || generateId('out');
      const invoiceId = existingTrip?.salesInvoiceId || generateId('inv');
      const existingOut = existingTrip?.outwardTxId ? state.outwardTransactions.find((o) => o.id === existingTrip.outwardTxId) : null;
      const existingInv = existingTrip?.salesInvoiceId ? state.salesInvoices.find((i) => i.id === existingTrip.salesInvoiceId) : null;

      const outwardNumber =
        existingOut?.outwardNumber ||
        nextDocNumber(state.settings.outwardPrefix || 'OUT', state.outwardTransactions.map((o) => o.outwardNumber), fyShort);
      const invoiceNumber =
        existingInv?.invoiceNumber ||
        nextDocNumber(state.settings.invoicePrefix || 'INV', state.salesInvoices.map((i) => i.invoiceNumber), fyShort);

      const dueDate = addDaysISO(payload.outwardDate, state.settings.defaultPaymentTermsDays || 15);
      const slipOrTrip = payload.outwardSlipNo.trim() || `Trip-${tripCode}`;

      outwardTx = {
        id: outwardId,
        outwardNumber,
        salesInvoiceId: invoiceId,
        date: payload.outwardDate,
        financialYear: fy,
        partyId: customer.id,
        companyId: customer.companyId,
        deliveryAddressId: null,
        productId: payload.itemId,
        quantity: Number(payload.quantity),
        unit: payload.unit,
        sellingRate: Number(payload.outwardRate),
        rateUnit: payload.unit === 'TON' ? 'Per TON' : payload.unit === 'KG' ? 'Per KG' : payload.unit === 'NOS' ? 'Per NOS' : 'Per Unit',
        subtotal: outwardTotal,
        discount: 0,
        additionalCharges: 0,
        taxPercent: 0,
        taxAmount: 0,
        finalAmount: outwardTotal,
        paymentDueDate: dueDate,
        vehicleType: veh?.type || 'Own',
        vehicleId: payload.vehicleId,
        vehicleNumber: payload.vehicleNumber,
        driverName: payload.driverName,
        challanNumber: slipOrTrip,
        deliveryPerson: payload.driverName,
        remarks: payload.outwardRemarks || `Trip #${tripCode}`,
        createdAt: existingOut?.createdAt || new Date().toISOString().slice(0, 10),
      };

      salesInvoice = {
        id: invoiceId,
        invoiceNumber,
        outwardTransactionId: outwardId,
        date: payload.outwardDate,
        dueDate,
        financialYear: fy,
        partyId: customer.id,
        companyId: customer.companyId,
        deliveryAddressId: null,
        productId: payload.itemId,
        quantity: Number(payload.quantity),
        unit: payload.unit,
        rate: Number(payload.outwardRate),
        rateUnit: payload.unit === 'TON' ? 'Per TON' : payload.unit === 'KG' ? 'Per KG' : payload.unit === 'NOS' ? 'Per NOS' : 'Per Unit',
        subtotal: outwardTotal,
        discount: 0,
        additionalCharges: 0,
        taxableAmount: outwardTotal,
        taxPercent: 0,
        gstMode: 'NONE',
        cgst: 0,
        sgst: 0,
        igst: 0,
        taxAmount: 0,
        roundOff: 0,
        finalAmount: outwardTotal,
        challanNumber: slipOrTrip,
        vehicleNumber: payload.vehicleNumber,
        remarks: payload.outwardRemarks || `Trip #${tripCode}`,
      };

      const isPaidOutward =
        payload.outwardPaymentMode &&
        !payload.outwardPaymentMode.toLowerCase().includes('credit') &&
        !payload.outwardPaymentMode.toLowerCase().includes('pending') &&
        !payload.outwardPaymentMode.toLowerCase().includes('unpaid');

      if (isPaidOutward && outwardTotal > 0) {
        autoCustomerPayment = {
          id: generateId('cpay'),
          receiptNumber: nextDocNumber(
            state.settings.receiptPrefix || 'RCP',
            state.customerPayments.map((p) => p.receiptNumber),
            fyShort
          ),
          date: payload.outwardDate,
          financialYear: fy,
          partyId: customer.id,
          amount: outwardTotal,
          paymentMode: payload.outwardPaymentMode,
          referenceNumber: slipOrTrip,
          isAdvance: false,
          allocations: [{ invoiceId, amount: outwardTotal }],
          remarks: `Auto receipt for Trip #${tripCode}`,
          createdAt: new Date().toISOString().slice(0, 10),
        };
      }
    }

    const tripEntry: TripEntry = {
      id: tripId,
      bookNo: payload.bookNo,
      tripNo,
      inwardSlipNo: payload.inwardSlipNo.trim(),
      outwardSlipNo: payload.outwardSlipNo.trim(),
      vehicleId: payload.vehicleId,
      vehicleNumber: payload.vehicleNumber,
      driverId: payload.driverId,
      driverName: payload.driverName,
      supplierPartyId: payload.supplierPartyId,
      inwardDate: payload.inwardDate,
      itemId: payload.itemId,
      itemName,
      unit: payload.unit,
      quantity: Number(payload.quantity),
      inwardRate: Number(payload.inwardRate),
      loadingCharges: Number(payload.loadingCharges) || 0,
      inwardTotal,
      inwardPaymentMode: payload.inwardPaymentMode,
      customerPartyId: payload.customerPartyId,
      outwardDate: payload.outwardDate,
      outwardRate: Number(payload.outwardRate),
      outwardTotal,
      outwardPaymentMode: payload.outwardPaymentMode,
      outwardRemarks: payload.outwardRemarks?.trim() || '',
      totalExpense,
      expenses,
      purchaseBillId: purchaseBill?.id,
      inwardTxId: inwardTx?.id,
      salesInvoiceId: salesInvoice?.id,
      outwardTxId: outwardTx?.id,
      createdAt: existingTrip?.createdAt || new Date().toISOString().slice(0, 10),
    };

    return {
      tripEntry,
      inwardTx,
      purchaseBill,
      autoSupplierPayment,
      outwardTx,
      salesInvoice,
      autoCustomerPayment,
    };
  };

  const createTripEntry = (payload: TripFormPayload): boolean => {
    if (isSupabaseConfigured && !tripsSchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_complete_upgrade_migration.sql in Supabase SQL Editor first.',
      });
      return false;
    }
    const tripId = generateId('trip');
    const tripNo = payload.tripNo || getNextTripNo(payload.bookNo);
    const built = buildTripAccounting(tripId, tripNo, payload);

    setState((prev) => ({
      ...prev,
      tripEntries: [built.tripEntry, ...(prev.tripEntries || [])],
      inwardTransactions: built.inwardTx ? [built.inwardTx, ...prev.inwardTransactions] : prev.inwardTransactions,
      purchaseBills: built.purchaseBill ? [built.purchaseBill, ...prev.purchaseBills] : prev.purchaseBills,
      supplierPayments: built.autoSupplierPayment
        ? [built.autoSupplierPayment, ...prev.supplierPayments]
        : prev.supplierPayments,
      outwardTransactions: built.outwardTx ? [built.outwardTx, ...prev.outwardTransactions] : prev.outwardTransactions,
      salesInvoices: built.salesInvoice ? [built.salesInvoice, ...prev.salesInvoices] : prev.salesInvoices,
      customerPayments: built.autoCustomerPayment
        ? [built.autoCustomerPayment, ...prev.customerPayments]
        : prev.customerPayments,
    }));

    void trackWrite(
      (async () => {
        if (built.inwardTx && built.purchaseBill) {
          await upsertInwardAndBillInSupabase(built.inwardTx, built.purchaseBill);
        }
        if (built.autoSupplierPayment) {
          await upsertSupplierPaymentInSupabase(built.autoSupplierPayment);
        }
        if (built.outwardTx && built.salesInvoice) {
          await upsertOutwardAndInvoiceInSupabase(built.outwardTx, built.salesInvoice);
        }
        if (built.autoCustomerPayment) {
          await upsertCustomerPaymentInSupabase(built.autoCustomerPayment);
        }
        await upsertTripEntryInSupabase(built.tripEntry);
      })()
    );

    addToast({
      type: 'success',
      title: `Trip #${built.tripEntry.bookNo}/${String(built.tripEntry.tripNo).padStart(3, '0')} saved`,
      description: `Inward ${formatINR(built.tripEntry.inwardTotal)} • Outward ${formatINR(built.tripEntry.outwardTotal)}`,
    });
    return true;
  };

  const updateTripEntry = (tripId: string, payload: TripFormPayload): boolean => {
    const existingTrip = (state.tripEntries || []).find((t) => t.id === tripId);
    if (!existingTrip) return false;

    const tripNo = payload.tripNo || existingTrip.tripNo;
    const built = buildTripAccounting(tripId, tripNo, payload, existingTrip);

    const oldBillId = existingTrip.purchaseBillId;
    const oldInwId = existingTrip.inwardTxId;
    const oldInvId = existingTrip.salesInvoiceId;
    const oldOutId = existingTrip.outwardTxId;

    const removedSupplierPayments = oldBillId
      ? state.supplierPayments.filter(
          (p) => p.remarks?.includes(`Auto payment for Trip`) && p.allocations.some((a) => a.purchaseBillId === oldBillId)
        )
      : [];
    const removedCustomerPayments = oldInvId
      ? state.customerPayments.filter(
          (p) => p.remarks?.includes(`Auto receipt for Trip`) && p.allocations.some((a) => a.invoiceId === oldInvId)
        )
      : [];

    const removedSpayIds = new Set(removedSupplierPayments.map((p) => p.id));
    const removedCpayIds = new Set(removedCustomerPayments.map((p) => p.id));

    setState((prev) => ({
      ...prev,
      tripEntries: (prev.tripEntries || []).map((t) => (t.id === tripId ? built.tripEntry : t)),
      inwardTransactions: [
        ...(built.inwardTx ? [built.inwardTx] : []),
        ...prev.inwardTransactions.filter((i) => i.id !== oldInwId && i.id !== built.inwardTx?.id),
      ],
      purchaseBills: [
        ...(built.purchaseBill ? [built.purchaseBill] : []),
        ...prev.purchaseBills.filter((b) => b.id !== oldBillId && b.id !== built.purchaseBill?.id),
      ],
      supplierPayments: [
        ...(built.autoSupplierPayment ? [built.autoSupplierPayment] : []),
        ...prev.supplierPayments.filter((p) => !removedSpayIds.has(p.id)),
      ],
      outwardTransactions: [
        ...(built.outwardTx ? [built.outwardTx] : []),
        ...prev.outwardTransactions.filter((o) => o.id !== oldOutId && o.id !== built.outwardTx?.id),
      ],
      salesInvoices: [
        ...(built.salesInvoice ? [built.salesInvoice] : []),
        ...prev.salesInvoices.filter((i) => i.id !== oldInvId && i.id !== built.salesInvoice?.id),
      ],
      customerPayments: [
        ...(built.autoCustomerPayment ? [built.autoCustomerPayment] : []),
        ...prev.customerPayments.filter((p) => !removedCpayIds.has(p.id)),
      ],
    }));

    void trackWrite(
      (async () => {
        for (const id of removedSpayIds) await deleteRecordFromSupabase('supplier_payments', id);
        for (const id of removedCpayIds) await deleteRecordFromSupabase('customer_payments', id);
        if (!built.purchaseBill && oldBillId) await deleteRecordFromSupabase('purchase_bills', oldBillId);
        if (!built.inwardTx && oldInwId) await deleteRecordFromSupabase('inward_transactions', oldInwId);
        if (!built.salesInvoice && oldInvId) await deleteRecordFromSupabase('sales_invoices', oldInvId);
        if (!built.outwardTx && oldOutId) await deleteRecordFromSupabase('outward_transactions', oldOutId);
        if (built.inwardTx && built.purchaseBill) await upsertInwardAndBillInSupabase(built.inwardTx, built.purchaseBill);
        if (built.autoSupplierPayment) await upsertSupplierPaymentInSupabase(built.autoSupplierPayment);
        if (built.outwardTx && built.salesInvoice) await upsertOutwardAndInvoiceInSupabase(built.outwardTx, built.salesInvoice);
        if (built.autoCustomerPayment) await upsertCustomerPaymentInSupabase(built.autoCustomerPayment);
        await upsertTripEntryInSupabase(built.tripEntry);
      })()
    );

    addToast({ type: 'success', title: `Trip #${built.tripEntry.bookNo}/${String(built.tripEntry.tripNo).padStart(3, '0')} updated` });
    return true;
  };

  const deleteTripEntry = (tripId: string): boolean => {
    const trip = (state.tripEntries || []).find((t) => t.id === tripId);
    if (!trip) return false;

    const autoSpays = trip.purchaseBillId
      ? state.supplierPayments
          .filter((p) => p.allocations.some((a) => a.purchaseBillId === trip.purchaseBillId))
          .map((p) => p.id)
      : [];
    const autoCpays = trip.salesInvoiceId
      ? state.customerPayments
          .filter((p) => p.allocations.some((a) => a.invoiceId === trip.salesInvoiceId))
          .map((p) => p.id)
      : [];

    setState((prev) => ({
      ...prev,
      tripEntries: (prev.tripEntries || []).filter((t) => t.id !== tripId),
      inwardTransactions: prev.inwardTransactions.filter((i) => i.id !== trip.inwardTxId),
      purchaseBills: prev.purchaseBills.filter((b) => b.id !== trip.purchaseBillId),
      supplierPayments: prev.supplierPayments.filter((p) => !autoSpays.includes(p.id)),
      outwardTransactions: prev.outwardTransactions.filter((o) => o.id !== trip.outwardTxId),
      salesInvoices: prev.salesInvoices.filter((i) => i.id !== trip.salesInvoiceId),
      customerPayments: prev.customerPayments.filter((p) => !autoCpays.includes(p.id)),
    }));

    void trackWrite(
      (async () => {
        for (const id of autoSpays) await deleteRecordFromSupabase('supplier_payments', id);
        for (const id of autoCpays) await deleteRecordFromSupabase('customer_payments', id);
        await deleteRecordFromSupabase('trip_entries', tripId);
        if (trip.inwardTxId) await deleteRecordFromSupabase('inward_transactions', trip.inwardTxId);
        if (trip.outwardTxId) await deleteRecordFromSupabase('outward_transactions', trip.outwardTxId);
      })()
    );

    addToast({ type: 'success', title: 'Trip deleted', description: `Trip #${trip.bookNo}/${String(trip.tripNo).padStart(3, '0')} removed.` });
    return true;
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
      adjustmentNumber: nextSimpleCode('STK', state.stockAdjustments.map((s) => s.adjustmentNumber), 4),
    };
    const itemName =
      data.itemType === 'RawMaterial'
        ? state.rawMaterials.find((r) => r.id === data.itemId)?.name || data.itemId
        : state.products.find((p) => p.id === data.itemId)?.name || data.itemId;
    setState((prev) => ({ ...prev, stockAdjustments: [adj, ...prev.stockAdjustments] }));
    void trackWrite(upsertStockAdjustmentInSupabase(adj, itemName));
    addToast({ type: 'success', title: 'Stock adjustment recorded' });
    return true;
  };

  // ---------------- SETTINGS ----------------
  const updateSettings = (data: Partial<BusinessSettings>) => {
    setState((prev) => {
      const updated = { ...prev.settings, ...data };
      void trackWrite(upsertSettingsInSupabase(updated));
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
        void trackWrite(upsertSettingsInSupabase(updatedSettings));
        return { ...prev, settings: updatedSettings };
      });
      addToast({ type: 'success', title: 'Payment mode added', description: trimmed });
    },
    [addToast, trackWrite]
  );

  return (
    <ERPContext.Provider
      value={{
        state,
        syncStatus,
        lastSyncedAt,
        machinerySchemaReady,
        tripsSchemaReady,
        refreshFromDatabase,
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
        addMachine,
        updateMachine,
        deleteMachine,
        addMachineryCost,
        updateMachineryCost,
        deleteMachineryCost,
        ensureSelfParty,
        addDriver,
        deleteDriver,
        addTripExpenseTopic,
        addItemUnit,
        getNextTripNo,
        createTripEntry,
        updateTripEntry,
        deleteTripEntry,
        addStockAdjustment,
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
