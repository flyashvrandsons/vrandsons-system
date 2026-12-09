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
  Labour,
  LabourTransaction,
  GeneratedBill,
  WeightUnit,
} from '../types/erp';
import { createDemoERPState, createEmptyERPState } from '../data/demoData';
import {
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
  upsertLabourInSupabase,
  upsertLabourTransactionInSupabase,
  upsertGeneratedBillInSupabase,
  deleteGeneratedBillFromSupabase,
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
  labourSchemaReady: boolean;
  generatedBillsSchemaReady: boolean;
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
  // Labours & Daily Payments / Udhar
  addLabour: (data: Omit<Labour, 'id' | 'labourCode'>) => Labour | null;
  updateLabour: (id: string, data: Partial<Labour>) => boolean;
  deleteLabour: (id: string) => boolean;
  addLabourTransaction: (data: Omit<LabourTransaction, 'id' | 'financialYear'>) => boolean;
  updateLabourTransaction: (id: string, data: Partial<LabourTransaction>) => boolean;
  deleteLabourTransaction: (id: string) => void;
  // Generated Bills
  addGeneratedBill: (data: Omit<GeneratedBill, 'id' | 'createdAt'>) => GeneratedBill;
  updateGeneratedBill: (id: string, data: Partial<GeneratedBill>) => GeneratedBill | null;
  deleteGeneratedBill: (id: string) => void;
  // Stock adjustments
  addStockAdjustment: (data: Omit<StockAdjustment, 'id' | 'adjustmentNumber'>) => boolean;
  // Settings & Configurations
  updateSettings: (data: Partial<BusinessSettings>) => void;
  addPaymentMode: (mode: string) => void;
  deletePaymentMode: (mode: string) => void;
  addMachineCategory: (category: string) => void;
  deleteMachineCategory: (category: string) => void;
  addMachineryCostCategory: (category: string) => void;
  deleteMachineryCostCategory: (category: string) => void;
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
          generatedBills: Array.isArray(parsed.generatedBills) ? parsed.generatedBills : [],
          loginLogs: Array.isArray(parsed.loginLogs) ? parsed.loginLogs : [],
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
  const [labourSchemaReady, setLabourSchemaReady] = useState<boolean>(true);
  const [generatedBillsSchemaReady, setGeneratedBillsSchemaReady] = useState<boolean>(true);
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
      setLabourSchemaReady((prev) => {
        const nextReady = !remote.labourTablesMissing;
        return prev === nextReady ? prev : nextReady;
      });
      setGeneratedBillsSchemaReady((prev) => {
        const nextReady = !remote.generatedBillsTableMissing;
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
          labours: remote.labourTablesMissing ? prev.labours : remote.partial.labours || [],
          labourTransactions: remote.labourTablesMissing ? prev.labourTransactions : remote.partial.labourTransactions || [],
          generatedBills: remote.generatedBillsTableMissing
            ? (remote.partial.generatedBills && remote.partial.generatedBills.length > 0
                ? remote.partial.generatedBills
                : prev.generatedBills || [])
            : remote.partial.generatedBills || [],
          loginLogs: remote.loginLogsTableMissing
            ? (remote.partial.loginLogs && remote.partial.loginLogs.length > 0
                ? remote.partial.loginLogs
                : prev.loginLogs || [])
            : remote.partial.loginLogs || [],
          settings: mergedSettings,
        };
        try {
          if (JSON.stringify(prev) === JSON.stringify(next)) {
            return prev;
          }
        } catch {
          // fallback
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
      setLabourSchemaReady(!remote.labourTablesMissing);
      setGeneratedBillsSchemaReady(!remote.generatedBillsTableMissing);

      setState((prev) => ({
        ...prev,
        ...remote.partial,
        machines: remote.machineryTablesMissing ? [] : remote.partial.machines || [],
        machineryCosts: remote.machineryTablesMissing ? [] : remote.partial.machineryCosts || [],
        labours: remote.labourTablesMissing ? [] : remote.partial.labours || [],
        labourTransactions: remote.labourTablesMissing ? [] : remote.partial.labourTransactions || [],
        generatedBills: remote.partial.generatedBills || [],
        loginLogs: remote.partial.loginLogs || [],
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
    void trackWrite(deleteRecordFromSupabase('products', id));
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
    const finalAmount = exactTotal;
    const roundOff = 0;
    return { normalizedKg, subtotal, taxableAmount, taxAmount, cgst, sgst, igst, roundOff, finalAmount };
  };

  const resolveOptionalParty = (partyId: string): { party: Party; created: boolean } => {
    const existing = state.parties.find((pt) => pt.id === partyId);
    if (existing) return { party: existing, created: false };
    const fallbackExisting = state.parties.find((pt) => pt.id === 'party_walkin_general');
    if (fallbackExisting) return { party: fallbackExisting, created: false };
    const createdParty: Party = {
      id: 'party_walkin_general',
      partyCode: 'PRT-GEN',
      type: 'Both',
      companyId: null,
      partyName: 'General / Walk-in Party',
      contactPerson: '',
      mobile: '',
      city: '',
      state: 'Gujarat',
      pinCode: '',
      status: 'Active',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    return { party: createdParty, created: true };
  };

  const resolveOptionalRawMaterial = (rmId: string): { rawMaterial: RawMaterial; created: boolean } => {
    const existing = state.rawMaterials.find((m) => m.id === rmId);
    if (existing) return { rawMaterial: existing, created: false };
    const fallbackExisting = state.rawMaterials.find((m) => m.id === 'rm_general_default');
    if (fallbackExisting) return { rawMaterial: fallbackExisting, created: false };
    const createdRm: RawMaterial = {
      id: 'rm_general_default',
      code: 'RM-GEN',
      name: 'General Material',
      category: 'Other',
      preferredUnit: 'TON',
      openingStockKg: 0,
      minStockKg: 0,
      defaultRatePerTon: 0,
      status: 'Active',
    };
    return { rawMaterial: createdRm, created: true };
  };

  const resolveOptionalProduct = (productId: string): { product: Product; created: boolean } => {
    const existing = state.products.find((p) => p.id === productId);
    if (existing) return { product: existing, created: false };
    const fallbackExisting = state.products.find((p) => p.id === 'prd_general_default');
    if (fallbackExisting) return { product: fallbackExisting, created: false };
    const createdProd: Product = {
      id: 'prd_general_default',
      code: 'PRD-GEN',
      name: 'General Product',
      category: 'Flyash Bricks',
      description: '',
      unit: 'PCS',
      openingStock: 0,
      minStock: 0,
      defaultSellingRate: 0,
      defaultRateUnit: 'Per Brick',
      status: 'Active',
    };
    return { product: createdProd, created: true };
  };

  const createInwardAndPurchase = (payload: InwardFormPayload): boolean => {
    const { party, created: partyCreated } = resolveOptionalParty(payload.partyId);
    const { rawMaterial, created: rmCreated } = resolveOptionalRawMaterial(payload.rawMaterialId);
    const effectiveDate = payload.date || new Date().toISOString().slice(0, 10);
    const effectiveDueDate = payload.paymentDueDate || effectiveDate;
    const normalizedPayload: InwardFormPayload = {
      ...payload,
      date: effectiveDate,
      paymentDueDate: effectiveDueDate,
      partyId: party.id,
      rawMaterialId: rawMaterial.id,
      quantity: Number(payload.quantity) || 0,
      purchaseRate: Number(payload.purchaseRate) || 0,
    };
    const fy = getFinancialYear(effectiveDate);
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
    const calc = computePurchaseTotals(normalizedPayload);

    const inward: InwardTransaction = {
      id: inwardId,
      inwardNumber,
      purchaseBillId: billId,
      date: effectiveDate,
      financialYear: fy,
      partyId: party.id,
      companyId: party.companyId,
      rawMaterialId: rawMaterial.id,
      quantity: normalizedPayload.quantity,
      unit: normalizedPayload.unit || rawMaterial.preferredUnit || 'TON',
      normalizedKg: calc.normalizedKg,
      purchaseRate: normalizedPayload.purchaseRate,
      rateUnit: normalizedPayload.rateUnit,
      subtotal: calc.subtotal,
      discount: normalizedPayload.discount,
      freightCharges: normalizedPayload.freightCharges,
      taxPercent: normalizedPayload.gstMode === 'NONE' ? 0 : normalizedPayload.taxPercent,
      taxAmount: calc.taxAmount,
      finalAmount: calc.finalAmount,
      paymentDueDate: effectiveDueDate,
      vehicleType: normalizedPayload.vehicleType,
      vehicleId: normalizedPayload.vehicleId,
      vehicleNumber: normalizedPayload.vehicleNumber,
      driverName: normalizedPayload.driverName,
      challanNumber: normalizedPayload.challanNumber,
      factoryDeliveryAddress: normalizedPayload.factoryDeliveryAddress,
      deliveryPerson: normalizedPayload.deliveryPerson,
      remarks: normalizedPayload.remarks,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    const bill: PurchaseBill = {
      id: billId,
      purchaseNumber,
      inwardTransactionId: inwardId,
      date: effectiveDate,
      dueDate: effectiveDueDate,
      financialYear: fy,
      partyId: party.id,
      companyId: party.companyId,
      rawMaterialId: rawMaterial.id,
      quantity: normalizedPayload.quantity,
      unit: normalizedPayload.unit || rawMaterial.preferredUnit || 'TON',
      normalizedKg: calc.normalizedKg,
      rate: normalizedPayload.purchaseRate,
      rateUnit: normalizedPayload.rateUnit,
      subtotal: calc.subtotal,
      discount: normalizedPayload.discount,
      freightCharges: normalizedPayload.freightCharges,
      taxableAmount: calc.taxableAmount,
      taxPercent: normalizedPayload.gstMode === 'NONE' ? 0 : normalizedPayload.taxPercent,
      gstMode: normalizedPayload.gstMode,
      cgst: calc.cgst,
      sgst: calc.sgst,
      igst: calc.igst,
      taxAmount: calc.taxAmount,
      roundOff: calc.roundOff,
      finalAmount: calc.finalAmount,
      challanNumber: normalizedPayload.challanNumber,
      vehicleNumber: normalizedPayload.vehicleNumber,
      remarks: normalizedPayload.remarks,
    };

    let newPayment: SupplierPayment | null = null;
    if (normalizedPayload.initialAmountPaid && normalizedPayload.initialAmountPaid > 0) {
      const allocAmt = Math.min(normalizedPayload.initialAmountPaid, calc.finalAmount);
      const isAdvance = normalizedPayload.initialAmountPaid > calc.finalAmount;
      newPayment = {
        id: generateId('spay'),
        paymentNumber: nextDocNumber(
          state.settings.paymentPrefix || 'PAY',
          state.supplierPayments.map((p) => p.paymentNumber),
          fyShort
        ),
        date: effectiveDate,
        financialYear: fy,
        partyId: party.id,
        amount: normalizedPayload.initialAmountPaid,
        paymentMode: normalizedPayload.initialPaymentMode || 'Cash',
        referenceNumber: normalizedPayload.initialPaymentRef,
        isAdvance,
        allocations: [{ purchaseBillId: billId, amount: allocAmt }],
        remarks: `Payment recorded with ${inwardNumber}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
    }

    setState((prev) => ({
      ...prev,
      parties: partyCreated ? [...prev.parties, party] : prev.parties,
      rawMaterials: rmCreated ? [...prev.rawMaterials, rawMaterial] : prev.rawMaterials,
      inwardTransactions: [inward, ...prev.inwardTransactions],
      purchaseBills: [bill, ...prev.purchaseBills],
      supplierPayments: newPayment ? [newPayment, ...prev.supplierPayments] : prev.supplierPayments,
    }));
    void trackWrite(
      (async () => {
        if (partyCreated) await upsertPartyInSupabase(party);
        if (rmCreated) await upsertRawMaterialInSupabase(rawMaterial);
        await upsertInwardAndBillInSupabase(inward, bill);
        if (newPayment) await upsertSupplierPaymentInSupabase(newPayment);
      })()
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

    const { party, created: partyCreated } = resolveOptionalParty(payload.partyId);
    const { rawMaterial, created: rmCreated } = resolveOptionalRawMaterial(payload.rawMaterialId);
    const effectiveDate = payload.date || existing.date || new Date().toISOString().slice(0, 10);
    const effectiveDueDate = payload.paymentDueDate || effectiveDate;
    const normalizedPayload: InwardFormPayload = {
      ...payload,
      date: effectiveDate,
      paymentDueDate: effectiveDueDate,
      partyId: party.id,
      rawMaterialId: rawMaterial.id,
      quantity: Number(payload.quantity) || 0,
      purchaseRate: Number(payload.purchaseRate) || 0,
    };

    const calc = computePurchaseTotals(normalizedPayload);

    // Check explicitly settled payments against bill
    const billFin = getPurchaseBillFinancials(state, existingBill);
    if (calc.finalAmount < billFin.explicitSettledAmount - 0.01) {
      addToast({
        type: 'error',
        title: 'Bill amount below settled payments',
        description: `Already settled ${billFin.explicitSettledAmount.toLocaleString('en-IN')}. Adjust payments/debit notes first.`,
      });
      return false;
    }

    const fy = getFinancialYear(effectiveDate);

    const updatedInward: InwardTransaction = {
      ...existing,
      date: effectiveDate,
      financialYear: fy,
      partyId: party.id,
      companyId: party.companyId,
      rawMaterialId: rawMaterial.id,
      quantity: normalizedPayload.quantity,
      unit: normalizedPayload.unit,
      normalizedKg: calc.normalizedKg,
      purchaseRate: normalizedPayload.purchaseRate,
      rateUnit: normalizedPayload.rateUnit,
      subtotal: calc.subtotal,
      discount: normalizedPayload.discount,
      freightCharges: normalizedPayload.freightCharges,
      taxPercent: normalizedPayload.gstMode === 'NONE' ? 0 : normalizedPayload.taxPercent,
      taxAmount: calc.taxAmount,
      finalAmount: calc.finalAmount,
      paymentDueDate: effectiveDueDate,
      vehicleType: normalizedPayload.vehicleType,
      vehicleId: normalizedPayload.vehicleId,
      vehicleNumber: normalizedPayload.vehicleNumber,
      driverName: normalizedPayload.driverName,
      challanNumber: normalizedPayload.challanNumber,
      factoryDeliveryAddress: normalizedPayload.factoryDeliveryAddress,
      deliveryPerson: normalizedPayload.deliveryPerson,
      remarks: normalizedPayload.remarks,
    };

    const updatedBill: PurchaseBill = {
      ...existingBill,
      date: effectiveDate,
      dueDate: effectiveDueDate,
      financialYear: fy,
      partyId: party.id,
      companyId: party.companyId,
      rawMaterialId: rawMaterial.id,
      quantity: normalizedPayload.quantity,
      unit: normalizedPayload.unit,
      normalizedKg: calc.normalizedKg,
      rate: normalizedPayload.purchaseRate,
      rateUnit: normalizedPayload.rateUnit,
      subtotal: calc.subtotal,
      discount: normalizedPayload.discount,
      freightCharges: normalizedPayload.freightCharges,
      taxableAmount: calc.taxableAmount,
      taxPercent: normalizedPayload.gstMode === 'NONE' ? 0 : normalizedPayload.taxPercent,
      gstMode: normalizedPayload.gstMode,
      cgst: calc.cgst,
      sgst: calc.sgst,
      igst: calc.igst,
      taxAmount: calc.taxAmount,
      roundOff: calc.roundOff,
      finalAmount: calc.finalAmount,
      challanNumber: normalizedPayload.challanNumber,
      vehicleNumber: normalizedPayload.vehicleNumber,
      remarks: normalizedPayload.remarks,
    };

    setState((prev) => ({
      ...prev,
      parties: partyCreated ? [...prev.parties, party] : prev.parties,
      rawMaterials: rmCreated ? [...prev.rawMaterials, rawMaterial] : prev.rawMaterials,
      inwardTransactions: prev.inwardTransactions.map((i) => (i.id === inwardId ? updatedInward : i)),
      purchaseBills: prev.purchaseBills.map((b) => (b.id === existingBill.id ? updatedBill : b)),
    }));
    void trackWrite(
      (async () => {
        if (partyCreated) await upsertPartyInSupabase(party);
        if (rmCreated) await upsertRawMaterialInSupabase(rawMaterial);
        await upsertInwardAndBillInSupabase(updatedInward, updatedBill);
      })()
    );

    addToast({ type: 'success', title: 'Inward & Purchase Bill updated' });
    return true;
  };

  const deleteInwardAndPurchase = (inwardId: string): boolean => {
    const existing = state.inwardTransactions.find((i) => i.id === inwardId);
    const existingBill = state.purchaseBills.find(
      (b) => b.inwardTransactionId === inwardId || b.id === inwardId
    );
    if (!existing && !existingBill) return false;

    const targetInwardId = existing?.id || existingBill?.inwardTransactionId || inwardId;
    const billIdToDelete = existingBill?.id || null;

    // Clean up any payment allocations / note links referencing the deleted bill
    const updatedSupplierPayments: SupplierPayment[] = [];
    const nextSupplierPayments = state.supplierPayments.map((p) => {
      if (!billIdToDelete || !(p.allocations || []).some((a) => a.purchaseBillId === billIdToDelete)) {
        return p;
      }
      const nextAllocs = p.allocations.filter((a) => a.purchaseBillId !== billIdToDelete);
      const allocSum = round2(nextAllocs.reduce((s, a) => s + a.amount, 0));
      const updated: SupplierPayment = {
        ...p,
        allocations: nextAllocs,
        isAdvance: nextAllocs.length === 0 || p.amount - allocSum > 0.01,
      };
      updatedSupplierPayments.push(updated);
      return updated;
    });

    const nextAdjustments = state.adjustments.map((a) =>
      billIdToDelete && a.referenceType === 'Purchase Bill' && a.referenceId === billIdToDelete
        ? { ...a, referenceType: 'General' as const, referenceId: null }
        : a
    );

    setState((prev) => ({
      ...prev,
      inwardTransactions: prev.inwardTransactions.filter((i) => i.id !== targetInwardId),
      purchaseBills: billIdToDelete
        ? prev.purchaseBills.filter((b) => b.id !== billIdToDelete)
        : prev.purchaseBills,
      supplierPayments: nextSupplierPayments,
      adjustments: nextAdjustments,
    }));

    void trackWrite(
      (async () => {
        for (const pay of updatedSupplierPayments) {
          await upsertSupplierPaymentInSupabase(pay);
        }
        const okBill = billIdToDelete
          ? await deleteRecordFromSupabase('purchase_bills', billIdToDelete)
          : true;
        const okInw = existing
          ? await deleteRecordFromSupabase('inward_transactions', targetInwardId)
          : true;
        if ((!okBill || !okInw) && isSupabaseConfigured) {
          void refreshFromDatabase(false);
        }
        return okBill && okInw;
      })()
    );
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
    setState((prev) => ({
      ...prev,
      productionTransactions: prev.productionTransactions.filter((p) => p.id !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('production_transactions', id)).then((ok) => {
      if (!ok && isSupabaseConfigured) void refreshFromDatabase(false);
    });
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
    const finalAmount = exactTotal;
    const roundOff = 0;
    return { subtotal, taxableAmount, taxAmount, cgst, sgst, igst, roundOff, finalAmount };
  };

  const createOutwardAndInvoice = (payload: OutwardFormPayload): boolean => {
    const { party, created: partyCreated } = resolveOptionalParty(payload.partyId);
    const { product, created: prodCreated } = resolveOptionalProduct(payload.productId);
    const effectiveDate = payload.date || new Date().toISOString().slice(0, 10);
    const effectiveDueDate = payload.paymentDueDate || effectiveDate;
    const normalizedPayload: OutwardFormPayload = {
      ...payload,
      date: effectiveDate,
      paymentDueDate: effectiveDueDate,
      partyId: party.id,
      productId: product.id,
      unit: payload.unit || product.unit || 'PCS',
      quantity: Number(payload.quantity) || 0,
      sellingRate: Number(payload.sellingRate) || 0,
    };

    const fy = getFinancialYear(effectiveDate);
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
    const calc = computeSalesTotals(normalizedPayload);

    const outward: OutwardTransaction = {
      id: outwardId,
      outwardNumber,
      salesInvoiceId: invoiceId,
      date: effectiveDate,
      financialYear: fy,
      partyId: party.id,
      companyId: party.companyId,
      deliveryAddressId: normalizedPayload.deliveryAddressId,
      productId: product.id,
      quantity: normalizedPayload.quantity,
      unit: normalizedPayload.unit,
      sellingRate: normalizedPayload.sellingRate,
      rateUnit: normalizedPayload.rateUnit,
      subtotal: calc.subtotal,
      discount: normalizedPayload.discount,
      additionalCharges: normalizedPayload.additionalCharges,
      taxPercent: normalizedPayload.gstMode === 'NONE' ? 0 : normalizedPayload.taxPercent,
      taxAmount: calc.taxAmount,
      finalAmount: calc.finalAmount,
      paymentDueDate: effectiveDueDate,
      vehicleType: normalizedPayload.vehicleType,
      vehicleId: normalizedPayload.vehicleId,
      vehicleNumber: normalizedPayload.vehicleNumber,
      driverName: normalizedPayload.driverName,
      challanNumber: normalizedPayload.challanNumber,
      deliveryPerson: normalizedPayload.deliveryPerson,
      remarks: normalizedPayload.remarks,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    const invoice: SalesInvoice = {
      id: invoiceId,
      invoiceNumber,
      outwardTransactionId: outwardId,
      date: effectiveDate,
      dueDate: effectiveDueDate,
      financialYear: fy,
      partyId: party.id,
      companyId: party.companyId,
      deliveryAddressId: normalizedPayload.deliveryAddressId,
      productId: product.id,
      quantity: normalizedPayload.quantity,
      unit: normalizedPayload.unit,
      rate: normalizedPayload.sellingRate,
      rateUnit: normalizedPayload.rateUnit,
      subtotal: calc.subtotal,
      discount: normalizedPayload.discount,
      additionalCharges: normalizedPayload.additionalCharges,
      taxableAmount: calc.taxableAmount,
      taxPercent: normalizedPayload.gstMode === 'NONE' ? 0 : normalizedPayload.taxPercent,
      gstMode: normalizedPayload.gstMode,
      cgst: calc.cgst,
      sgst: calc.sgst,
      igst: calc.igst,
      taxAmount: calc.taxAmount,
      roundOff: calc.roundOff,
      finalAmount: calc.finalAmount,
      challanNumber: normalizedPayload.challanNumber,
      vehicleNumber: normalizedPayload.vehicleNumber,
      remarks: normalizedPayload.remarks,
    };

    let newReceipt: CustomerPayment | null = null;
    if (normalizedPayload.initialAmountReceived && normalizedPayload.initialAmountReceived > 0) {
      const allocAmt = Math.min(normalizedPayload.initialAmountReceived, calc.finalAmount);
      const isAdvance = normalizedPayload.initialAmountReceived > calc.finalAmount;
      newReceipt = {
        id: generateId('cpay'),
        receiptNumber: nextDocNumber(
          state.settings.receiptPrefix || 'RCP',
          state.customerPayments.map((p) => p.receiptNumber),
          fyShort
        ),
        date: effectiveDate,
        financialYear: fy,
        partyId: party.id,
        amount: normalizedPayload.initialAmountReceived,
        paymentMode: normalizedPayload.initialPaymentMode || 'Cash',
        referenceNumber: normalizedPayload.initialPaymentRef,
        isAdvance,
        allocations: [{ invoiceId, amount: allocAmt }],
        remarks: `Receipt recorded with ${outwardNumber}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
    }

    setState((prev) => ({
      ...prev,
      parties: partyCreated ? [...prev.parties, party] : prev.parties,
      products: prodCreated ? [...prev.products, product] : prev.products,
      outwardTransactions: [outward, ...prev.outwardTransactions],
      salesInvoices: [invoice, ...prev.salesInvoices],
      customerPayments: newReceipt ? [newReceipt, ...prev.customerPayments] : prev.customerPayments,
    }));
    void trackWrite(
      (async () => {
        if (partyCreated) await upsertPartyInSupabase(party);
        if (prodCreated) await upsertProductInSupabase(product);
        await upsertOutwardAndInvoiceInSupabase(outward, invoice);
        if (newReceipt) await upsertCustomerPaymentInSupabase(newReceipt);
      })()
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
    const { party, created: partyCreated } = resolveOptionalParty(payload.partyId);
    const { product, created: prodCreated } = resolveOptionalProduct(payload.productId);
    const effectiveDate = payload.date || existing.date || new Date().toISOString().slice(0, 10);
    const effectiveDueDate = payload.paymentDueDate || effectiveDate;
    const normalizedPayload: OutwardFormPayload = {
      ...payload,
      date: effectiveDate,
      paymentDueDate: effectiveDueDate,
      partyId: party.id,
      productId: product.id,
      unit: payload.unit || product.unit || existing.unit || 'PCS',
      quantity: Number(payload.quantity) || 0,
      sellingRate: Number(payload.sellingRate) || 0,
    };

    const calc = computeSalesTotals(normalizedPayload);
    const invFin = getSalesInvoiceFinancials(state, existingInv);
    if (calc.finalAmount < invFin.explicitSettledAmount - 0.01) {
      addToast({
        type: 'error',
        title: 'Invoice total below settled receipts',
        description: `Already settled ${invFin.explicitSettledAmount.toLocaleString('en-IN')}. Adjust receipts/credit notes first.`,
      });
      return false;
    }

    const fy = getFinancialYear(effectiveDate);

    const updatedOutward: OutwardTransaction = {
      ...existing,
      date: effectiveDate,
      financialYear: fy,
      partyId: party.id,
      companyId: party.companyId,
      deliveryAddressId: normalizedPayload.deliveryAddressId,
      productId: product.id,
      quantity: normalizedPayload.quantity,
      unit: normalizedPayload.unit,
      sellingRate: normalizedPayload.sellingRate,
      rateUnit: normalizedPayload.rateUnit,
      subtotal: calc.subtotal,
      discount: normalizedPayload.discount,
      additionalCharges: normalizedPayload.additionalCharges,
      taxPercent: normalizedPayload.gstMode === 'NONE' ? 0 : normalizedPayload.taxPercent,
      taxAmount: calc.taxAmount,
      finalAmount: calc.finalAmount,
      paymentDueDate: effectiveDueDate,
      vehicleType: normalizedPayload.vehicleType,
      vehicleId: normalizedPayload.vehicleId,
      vehicleNumber: normalizedPayload.vehicleNumber,
      driverName: normalizedPayload.driverName,
      challanNumber: normalizedPayload.challanNumber,
      deliveryPerson: normalizedPayload.deliveryPerson,
      remarks: normalizedPayload.remarks,
    };

    const updatedInvoice: SalesInvoice = {
      ...existingInv,
      date: effectiveDate,
      dueDate: effectiveDueDate,
      financialYear: fy,
      partyId: party.id,
      companyId: party.companyId,
      deliveryAddressId: normalizedPayload.deliveryAddressId,
      productId: product.id,
      quantity: normalizedPayload.quantity,
      unit: normalizedPayload.unit,
      rate: normalizedPayload.sellingRate,
      rateUnit: normalizedPayload.rateUnit,
      subtotal: calc.subtotal,
      discount: normalizedPayload.discount,
      additionalCharges: normalizedPayload.additionalCharges,
      taxableAmount: calc.taxableAmount,
      taxPercent: normalizedPayload.gstMode === 'NONE' ? 0 : normalizedPayload.taxPercent,
      gstMode: normalizedPayload.gstMode,
      cgst: calc.cgst,
      sgst: calc.sgst,
      igst: calc.igst,
      taxAmount: calc.taxAmount,
      roundOff: calc.roundOff,
      finalAmount: calc.finalAmount,
      challanNumber: normalizedPayload.challanNumber,
      vehicleNumber: normalizedPayload.vehicleNumber,
      remarks: normalizedPayload.remarks,
    };

    setState((prev) => ({
      ...prev,
      parties: partyCreated ? [...prev.parties, party] : prev.parties,
      products: prodCreated ? [...prev.products, product] : prev.products,
      outwardTransactions: prev.outwardTransactions.map((o) => (o.id === outwardId ? updatedOutward : o)),
      salesInvoices: prev.salesInvoices.map((i) => (i.id === existingInv.id ? updatedInvoice : i)),
    }));
    void trackWrite(
      (async () => {
        if (partyCreated) await upsertPartyInSupabase(party);
        if (prodCreated) await upsertProductInSupabase(product);
        await upsertOutwardAndInvoiceInSupabase(updatedOutward, updatedInvoice);
      })()
    );

    addToast({ type: 'success', title: 'Outward & Sales Invoice updated' });
    return true;
  };

  const deleteOutwardAndInvoice = (outwardId: string): boolean => {
    const existingOut = state.outwardTransactions.find((o) => o.id === outwardId);
    const existingInv = state.salesInvoices.find(
      (i) => i.outwardTransactionId === outwardId || i.id === outwardId
    );
    if (!existingOut && !existingInv) return false;

    const targetOutwardId = existingOut?.id || existingInv?.outwardTransactionId || outwardId;
    const invIdToDelete = existingInv?.id || null;

    // Clean up any receipt allocations / note links referencing the deleted invoice
    const updatedCustomerPayments: CustomerPayment[] = [];
    const nextCustomerPayments = state.customerPayments.map((p) => {
      if (!invIdToDelete || !(p.allocations || []).some((a) => a.invoiceId === invIdToDelete)) {
        return p;
      }
      const nextAllocs = p.allocations.filter((a) => a.invoiceId !== invIdToDelete);
      const allocSum = round2(nextAllocs.reduce((s, a) => s + a.amount, 0));
      const updated: CustomerPayment = {
        ...p,
        allocations: nextAllocs,
        isAdvance: nextAllocs.length === 0 || p.amount - allocSum > 0.01,
      };
      updatedCustomerPayments.push(updated);
      return updated;
    });

    const nextAdjustments = state.adjustments.map((a) =>
      invIdToDelete && a.referenceType === 'Sales Invoice' && a.referenceId === invIdToDelete
        ? { ...a, referenceType: 'General' as const, referenceId: null }
        : a
    );

    setState((prev) => ({
      ...prev,
      outwardTransactions: prev.outwardTransactions.filter((o) => o.id !== targetOutwardId),
      salesInvoices: invIdToDelete
        ? prev.salesInvoices.filter((i) => i.id !== invIdToDelete)
        : prev.salesInvoices,
      customerPayments: nextCustomerPayments,
      adjustments: nextAdjustments,
    }));

    void trackWrite(
      (async () => {
        for (const pay of updatedCustomerPayments) {
          await upsertCustomerPaymentInSupabase(pay);
        }
        const okInv = invIdToDelete
          ? await deleteRecordFromSupabase('sales_invoices', invIdToDelete)
          : true;
        const okOut = existingOut
          ? await deleteRecordFromSupabase('outward_transactions', targetOutwardId)
          : true;
        if ((!okInv || !okOut) && isSupabaseConfigured) {
          void refreshFromDatabase(false);
        }
        return okInv && okOut;
      })()
    );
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
    void trackWrite(deleteRecordFromSupabase('customer_payments', id)).then((ok) => {
      if (!ok && isSupabaseConfigured) void refreshFromDatabase(false);
    });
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
    void trackWrite(deleteRecordFromSupabase('supplier_payments', id)).then((ok) => {
      if (!ok && isSupabaseConfigured) void refreshFromDatabase(false);
    });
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
    const effectiveMachineId = data.machineId || (state.machines || [])[0]?.id || '';
    if (!effectiveMachineId) {
      addToast({ type: 'error', title: 'Please add a machine first' });
      return false;
    }
    const effectiveDate = data.date || new Date().toISOString().slice(0, 10);
    const cost: MachineryCost = {
      ...data,
      machineId: effectiveMachineId,
      date: effectiveDate,
      id: generateId('mcst'),
      financialYear: getFinancialYear(effectiveDate),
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

  // ---------------- LABOUR MANAGEMENT (DAILY WAGE + UDHAR KHATA) ----------------
  const addLabour = (data: Omit<Labour, 'id' | 'labourCode'>): Labour | null => {
    if (isSupabaseConfigured && !labourSchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_labour_migration.sql in Supabase SQL Editor first.',
      });
      return null;
    }
    const labour: Labour = {
      ...data,
      id: generateId('lbr'),
      labourCode: nextSimpleCode('LBR', (state.labours || []).map((l) => l.labourCode), 3),
    };
    setState((prev) => ({ ...prev, labours: [labour, ...(prev.labours || [])] }));
    void trackWrite(upsertLabourInSupabase(labour)).then((ok) => {
      if (!ok && isSupabaseConfigured) {
        setState((prev) => ({ ...prev, labours: (prev.labours || []).filter((l) => l.id !== labour.id) }));
      }
    });
    addToast({ type: 'success', title: 'Labour added', description: `${labour.labourCode} • ${labour.name}` });
    return labour;
  };

  const updateLabour = (id: string, data: Partial<Labour>): boolean => {
    if (isSupabaseConfigured && !labourSchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_labour_migration.sql in Supabase SQL Editor first.',
      });
      return false;
    }
    setState((prev) => {
      const updated = (prev.labours || []).map((l) => (l.id === id ? { ...l, ...data } : l));
      const target = updated.find((l) => l.id === id);
      if (target) void trackWrite(upsertLabourInSupabase(target));
      return { ...prev, labours: updated };
    });
    addToast({ type: 'success', title: 'Labour updated' });
    return true;
  };

  const deleteLabour = (id: string): boolean => {
    setState((prev) => ({
      ...prev,
      labours: (prev.labours || []).filter((l) => l.id !== id),
      labourTransactions: (prev.labourTransactions || []).filter((t) => t.labourId !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('labours', id));
    addToast({ type: 'success', title: 'Labour deleted' });
    return true;
  };

  const addLabourTransaction = (data: Omit<LabourTransaction, 'id' | 'financialYear'>): boolean => {
    if (isSupabaseConfigured && !labourSchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_labour_migration.sql in Supabase SQL Editor first.',
      });
      return false;
    }
    const effectiveDate = data.date || new Date().toISOString().slice(0, 10);
    const tx: LabourTransaction = {
      ...data,
      date: effectiveDate,
      id: generateId('ltx'),
      financialYear: getFinancialYear(effectiveDate),
    };
    const needsTeamRecord =
      tx.labourId === 'lbr_monthly_team' &&
      !(state.labours || []).some((l) => l.id === 'lbr_monthly_team');
    const teamLabour: Labour | null = needsTeamRecord
      ? {
          id: 'lbr_monthly_team',
          labourCode: 'TEAM',
          name: 'All Labours (Monthly)',
          mobile: '',
          role: 'All Workers',
          dailyWage: 0,
          status: 'Active',
          remarks: 'Combined monthly labour payout',
        }
      : null;

    setState((prev) => ({
      ...prev,
      labours:
        teamLabour && !(prev.labours || []).some((l) => l.id === teamLabour.id)
          ? [...(prev.labours || []), teamLabour]
          : prev.labours,
      labourTransactions: [tx, ...(prev.labourTransactions || [])],
    }));

    if (teamLabour) {
      void trackWrite(upsertLabourInSupabase(teamLabour));
    }
    void trackWrite(upsertLabourTransactionInSupabase(tx)).then((ok) => {
      if (!ok && isSupabaseConfigured) {
        setState((prev) => ({
          ...prev,
          labourTransactions: (prev.labourTransactions || []).filter((t) => t.id !== tx.id),
        }));
      }
    });
    addToast({ type: 'success', title: 'Monthly labour payment saved' });
    return true;
  };

  const updateLabourTransaction = (id: string, data: Partial<LabourTransaction>): boolean => {
    if (isSupabaseConfigured && !labourSchemaReady) {
      addToast({
        type: 'error',
        title: 'Database setup needed',
        description: 'Run supabase_labour_migration.sql in Supabase SQL Editor first.',
      });
      return false;
    }
    const needsTeamRecord =
      data.labourId === 'lbr_monthly_team' &&
      !(state.labours || []).some((l) => l.id === 'lbr_monthly_team');
    const teamLabour: Labour | null = needsTeamRecord
      ? {
          id: 'lbr_monthly_team',
          labourCode: 'TEAM',
          name: 'All Labours (Monthly)',
          mobile: '',
          role: 'All Workers',
          dailyWage: 0,
          status: 'Active',
          remarks: 'Combined monthly labour payout',
        }
      : null;

    if (teamLabour) {
      void trackWrite(upsertLabourInSupabase(teamLabour));
    }
    setState((prev) => {
      const updated = (prev.labourTransactions || []).map((t) =>
        t.id === id
          ? {
              ...t,
              ...data,
              financialYear: data.date ? getFinancialYear(data.date) : t.financialYear,
            }
          : t
      );
      const target = updated.find((t) => t.id === id);
      if (target) void trackWrite(upsertLabourTransactionInSupabase(target));
      return {
        ...prev,
        labours:
          teamLabour && !(prev.labours || []).some((l) => l.id === teamLabour.id)
            ? [...(prev.labours || []), teamLabour]
            : prev.labours,
        labourTransactions: updated,
      };
    });
    addToast({ type: 'success', title: 'Labour payment updated' });
    return true;
  };

  const deleteLabourTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      labourTransactions: (prev.labourTransactions || []).filter((t) => t.id !== id),
    }));
    void trackWrite(deleteRecordFromSupabase('labour_transactions', id));
    addToast({ type: 'success', title: 'Labour entry deleted' });
  };

  // ---------------- GENERATED BILLS ----------------
  const addGeneratedBill = (data: Omit<GeneratedBill, 'id' | 'createdAt'>): GeneratedBill => {
    const bill: GeneratedBill = {
      ...data,
      id: generateId('gbill'),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({
      ...prev,
      generatedBills: [bill, ...(prev.generatedBills || [])],
    }));
    void trackWrite(upsertGeneratedBillInSupabase(bill));
    addToast({
      type: 'success',
      title: 'Bill saved',
      description: `${bill.billType} #${bill.billNumber}`,
    });
    return bill;
  };

  const updateGeneratedBill = (id: string, data: Partial<GeneratedBill>): GeneratedBill | null => {
    const existing = (state.generatedBills || []).find((b) => b.id === id);
    if (!existing) return null;
    const updatedBill: GeneratedBill = { ...existing, ...data };
    setState((prev) => ({
      ...prev,
      generatedBills: (prev.generatedBills || []).map((b) => (b.id === id ? updatedBill : b)),
    }));
    void trackWrite(upsertGeneratedBillInSupabase(updatedBill));
    addToast({
      type: 'success',
      title: 'Bill updated',
      description: `${updatedBill.billType} #${updatedBill.billNumber}`,
    });
    return updatedBill;
  };

  const deleteGeneratedBill = (id: string) => {
    setState((prev) => ({
      ...prev,
      generatedBills: (prev.generatedBills || []).filter((b) => b.id !== id),
    }));
    void trackWrite(deleteGeneratedBillFromSupabase(id));
    addToast({ type: 'success', title: 'Bill deleted' });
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

  const deletePaymentMode = useCallback(
    (mode: string) => {
      let deleted = false;
      let blocked = false;
      setState((prev) => {
        const existing = prev.settings.paymentModes || ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other'];
        if (existing.length <= 1) {
          blocked = true;
          return prev;
        }
        const updatedModes = existing.filter((m) => m !== mode);
        if (updatedModes.length === existing.length) return prev;
        deleted = true;
        const updatedSettings = { ...prev.settings, paymentModes: updatedModes };
        void trackWrite(upsertSettingsInSupabase(updatedSettings));
        return { ...prev, settings: updatedSettings };
      });
      if (blocked) {
        addToast({
          type: 'error',
          title: 'Cannot remove last payment mode',
          description: 'At least one payment mode must remain.',
        });
      } else if (deleted) {
        addToast({ type: 'success', title: 'Payment mode deleted', description: mode });
      }
    },
    [addToast, trackWrite]
  );

  const DEFAULT_MACHINE_CATS = [
    'Brick Press',
    'Pan Mixer',
    'Conveyor Belt',
    'Loader / JCB',
    'Generator / DG',
    'Curing / Boiler',
    'Electrical Panel',
    'Other',
  ];

  const addMachineCategory = useCallback(
    (category: string) => {
      const trimmed = category.trim();
      if (!trimmed) return;
      let added = false;
      setState((prev) => {
        const existing = prev.settings.machineCategories?.length
          ? prev.settings.machineCategories
          : DEFAULT_MACHINE_CATS;
        if (existing.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
          return prev;
        }
        added = true;
        const updatedCats = [...existing, trimmed];
        const updatedSettings = { ...prev.settings, machineCategories: updatedCats };
        void trackWrite(upsertSettingsInSupabase(updatedSettings));
        return { ...prev, settings: updatedSettings };
      });
      if (added) {
        addToast({ type: 'success', title: 'Machine category added', description: trimmed });
      }
    },
    [addToast, trackWrite]
  );

  const deleteMachineCategory = useCallback(
    (category: string) => {
      let deleted = false;
      let blocked = false;
      setState((prev) => {
        const existing = prev.settings.machineCategories?.length
          ? prev.settings.machineCategories
          : DEFAULT_MACHINE_CATS;
        if (existing.length <= 1) {
          blocked = true;
          return prev;
        }
        const updatedCats = existing.filter((c) => c !== category);
        if (updatedCats.length === existing.length) return prev;
        deleted = true;
        const updatedSettings = { ...prev.settings, machineCategories: updatedCats };
        void trackWrite(upsertSettingsInSupabase(updatedSettings));
        return { ...prev, settings: updatedSettings };
      });
      if (blocked) {
        addToast({
          type: 'error',
          title: 'Cannot remove last category',
          description: 'At least one machine category must remain.',
        });
      } else if (deleted) {
        addToast({ type: 'success', title: 'Machine category deleted', description: category });
      }
    },
    [addToast, trackWrite]
  );

  const DEFAULT_COST_CATS = [
    'Maintenance',
    'Repair',
    'Spare Parts',
    'Service',
    'Electrical',
    'Oil & Lubrication',
    'Overhaul',
    'Installation',
    'Other',
  ];

  const addMachineryCostCategory = useCallback(
    (category: string) => {
      const trimmed = category.trim();
      if (!trimmed) return;
      let added = false;
      setState((prev) => {
        const existing = prev.settings.machineryCostCategories?.length
          ? prev.settings.machineryCostCategories
          : DEFAULT_COST_CATS;
        if (existing.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
          return prev;
        }
        added = true;
        const updatedCats = [...existing, trimmed];
        const updatedSettings = { ...prev.settings, machineryCostCategories: updatedCats };
        void trackWrite(upsertSettingsInSupabase(updatedSettings));
        return { ...prev, settings: updatedSettings };
      });
      if (added) {
        addToast({ type: 'success', title: 'Cost category added', description: trimmed });
      }
    },
    [addToast, trackWrite]
  );

  const deleteMachineryCostCategory = useCallback(
    (category: string) => {
      let deleted = false;
      let blocked = false;
      setState((prev) => {
        const existing = prev.settings.machineryCostCategories?.length
          ? prev.settings.machineryCostCategories
          : DEFAULT_COST_CATS;
        if (existing.length <= 1) {
          blocked = true;
          return prev;
        }
        const updatedCats = existing.filter((c) => c !== category);
        if (updatedCats.length === existing.length) return prev;
        deleted = true;
        const updatedSettings = { ...prev.settings, machineryCostCategories: updatedCats };
        void trackWrite(upsertSettingsInSupabase(updatedSettings));
        return { ...prev, settings: updatedSettings };
      });
      if (blocked) {
        addToast({
          type: 'error',
          title: 'Cannot remove last category',
          description: 'At least one cost category must remain.',
        });
      } else if (deleted) {
        addToast({ type: 'success', title: 'Cost category deleted', description: category });
      }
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
        labourSchemaReady,
        generatedBillsSchemaReady,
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
        addLabour,
        updateLabour,
        deleteLabour,
        addLabourTransaction,
        updateLabourTransaction,
        deleteLabourTransaction,
        addGeneratedBill,
        updateGeneratedBill,
        deleteGeneratedBill,
        addStockAdjustment,
        updateSettings,
        addPaymentMode,
        deletePaymentMode,
        addMachineCategory,
        deleteMachineCategory,
        addMachineryCostCategory,
        deleteMachineryCostCategory,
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
