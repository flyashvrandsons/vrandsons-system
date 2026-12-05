import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
  Copy,
  Check,
  RefreshCw,
  Truck,
  User,
  X,
  Lock,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  PartyType,
  PaymentMode,
  SalesRateUnit,
  TripEntry,
  VehicleType,
} from '../../types/erp';
import { formatDate, formatINR, formatNumber, getTodayISO } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { PartyFormModal } from '../../components/parties/PartyFormModal';
import { PaymentModeSelector } from '../../components/ui/PaymentModeSelector';

const BOOK_YEARS = ['24-25', '25-26', '26-27', '27-28', '28-29'];

const UPGRADE_SQL_SNIPPET = `-- Run ONCE in Supabase Dashboard -> SQL Editor -> New Query
ALTER TABLE parties ADD COLUMN IF NOT EXISTS is_self BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE inward_transactions DROP CONSTRAINT IF EXISTS inward_transactions_raw_material_id_fkey;
ALTER TABLE production_transactions DROP CONSTRAINT IF EXISTS production_transactions_raw_material_id_fkey;
ALTER TABLE outward_transactions DROP CONSTRAINT IF EXISTS outward_transactions_product_id_fkey;

UPDATE business_settings
SET
  product_units = '["KG", "TON", "NOS", "PCS", "Bricks"]'::jsonb,
  payment_modes = '["Credit / Pending", "Cash", "UPI", "Bank Transfer", "Cheque", "Aangadiyu", "Other"]'::jsonb
WHERE id = 'settings_default';

CREATE TABLE IF NOT EXISTS machines (
    id TEXT PRIMARY KEY,
    machine_code TEXT UNIQUE NOT NULL,
    machine_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Production Machine',
    serial_number TEXT DEFAULT '',
    manufacturer TEXT DEFAULT '',
    purchase_date DATE NOT NULL,
    purchase_cost NUMERIC NOT NULL DEFAULT 0,
    installation_cost NUMERIC NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Maintenance', 'Inactive')),
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS machinery_costs (
    id TEXT PRIMARY KEY,
    machine_id TEXT NOT NULL REFERENCES machines(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    cost_category TEXT NOT NULL DEFAULT 'Maintenance',
    description TEXT NOT NULL,
    vendor_name TEXT DEFAULT '',
    amount NUMERIC NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    bill_number TEXT DEFAULT '',
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS drivers (
    id TEXT PRIMARY KEY,
    driver_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    mobile TEXT DEFAULT '',
    license_number TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS trip_expense_topics (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO trip_expense_topics (id, name) VALUES
  ('tet_diesel', 'Diesel / Fuel'),
  ('tet_toll', 'Toll Tax'),
  ('tet_driver', 'Driver Allowance / Bhattha'),
  ('tet_loading', 'Loading / Unloading'),
  ('tet_rto', 'RTO / Police / Entry'),
  ('tet_repair', 'Repair / Puncture'),
  ('tet_other', 'Other')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS trip_entries (
    id TEXT PRIMARY KEY,
    book_no TEXT NOT NULL,
    trip_no INTEGER NOT NULL,
    inward_slip_no TEXT DEFAULT '',
    outward_slip_no TEXT DEFAULT '',
    vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
    vehicle_number TEXT DEFAULT '',
    driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
    driver_name TEXT DEFAULT '',
    supplier_party_id TEXT REFERENCES parties(id) ON DELETE RESTRICT,
    inward_date DATE NOT NULL,
    item_id TEXT NOT NULL,
    item_name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'TON',
    quantity NUMERIC NOT NULL DEFAULT 0,
    inward_rate NUMERIC NOT NULL DEFAULT 0,
    loading_charges NUMERIC NOT NULL DEFAULT 0,
    inward_total NUMERIC NOT NULL DEFAULT 0,
    inward_payment_mode TEXT NOT NULL DEFAULT 'Credit / Pending',
    customer_party_id TEXT REFERENCES parties(id) ON DELETE RESTRICT,
    outward_date DATE NOT NULL,
    outward_rate NUMERIC NOT NULL DEFAULT 0,
    outward_total NUMERIC NOT NULL DEFAULT 0,
    outward_payment_mode TEXT NOT NULL DEFAULT 'Credit / Pending',
    outward_remarks TEXT DEFAULT '',
    total_expense NUMERIC NOT NULL DEFAULT 0,
    purchase_bill_id TEXT DEFAULT '',
    inward_tx_id TEXT DEFAULT '',
    sales_invoice_id TEXT DEFAULT '',
    outward_tx_id TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(book_no, trip_no)
);

CREATE TABLE IF NOT EXISTS trip_expenses (
    id TEXT PRIMARY KEY,
    trip_id TEXT NOT NULL REFERENCES trip_entries(id) ON DELETE CASCADE,
    line_no INTEGER NOT NULL DEFAULT 1,
    expense_topic TEXT NOT NULL,
    amount NUMERIC NOT NULL DEFAULT 0,
    remark TEXT DEFAULT '',
    party_id TEXT REFERENCES parties(id) ON DELETE SET NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE machinery_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_expense_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access policy" ON machines;
CREATE POLICY "Public full access policy" ON machines FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public full access policy" ON machinery_costs;
CREATE POLICY "Public full access policy" ON machinery_costs FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public full access policy" ON drivers;
CREATE POLICY "Public full access policy" ON drivers FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public full access policy" ON trip_expense_topics;
CREATE POLICY "Public full access policy" ON trip_expense_topics FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public full access policy" ON trip_entries;
CREATE POLICY "Public full access policy" ON trip_entries FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public full access policy" ON trip_expenses;
CREATE POLICY "Public full access policy" ON trip_expenses FOR ALL USING (true) WITH CHECK (true);`;

interface DraftExpenseRow {
  id: string;
  lineNo: number;
  expenseTopic: string;
  amount: number;
  remark: string;
  partyId: string | null;
  paymentMode: PaymentMode;
}

export const InwardOutwardPage: React.FC = () => {
  const {
    state,
    tripsSchemaReady,
    refreshFromDatabase,
    ensureSelfParty,
    addVehicle,
    addDriver,
    addProduct,
    addItemUnit,
    addTripExpenseTopic,
    getNextTripNo,
    createTripEntry,
    updateTripEntry,
    deleteTripEntry,
    requestConfirm,
    addToast,
  } = useERP();

  const [searchParams, setSearchParams] = useSearchParams();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<TripEntry | null>(null);
  const [bookFilter, setBookFilter] = useState<string>('All');
  const [sqlCopied, setSqlCopied] = useState(false);

  // Party Modal
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [partyModalType, setPartyModalType] = useState<PartyType>('Supplier');
  const [partyModalTarget, setPartyModalTarget] = useState<'supplier' | 'customer' | 'expense'>('supplier');

  // Inline Quick-Add Drawers inside Popup
  const [quickVehOpen, setQuickVehOpen] = useState(false);
  const [quickVehName, setQuickVehName] = useState('');
  const [quickVehNum, setQuickVehNum] = useState('');
  const [quickVehType, setQuickVehType] = useState<VehicleType>('Own');

  const [quickDriverOpen, setQuickDriverOpen] = useState(false);
  const [quickDriverName, setQuickDriverName] = useState('');
  const [quickDriverMobile, setQuickDriverMobile] = useState('');

  const [quickItemOpen, setQuickItemOpen] = useState(false);
  const [quickItemName, setQuickItemName] = useState('');
  const [quickItemUnit, setQuickItemUnit] = useState('TON');
  const [quickItemRate, setQuickItemRate] = useState<number>(0);

  const [quickUnitOpen, setQuickUnitOpen] = useState(false);
  const [quickUnitName, setQuickUnitName] = useState('');

  const [quickTopicOpen, setQuickTopicOpen] = useState(false);
  const [quickTopicName, setQuickTopicName] = useState('');

  // ---------------- FORM STATE (Unified Item Inward-Outward) ----------------
  const defaultBook = state.settings.financialYear?.replace('FY ', '') || '26-27';
  const [bookNo, setBookNo] = useState(BOOK_YEARS.includes(defaultBook) ? defaultBook : '26-27');
  const [tripNo, setTripNo] = useState<number>(1);
  const [inwardSlipNo, setInwardSlipNo] = useState('');

  const [vehicleId, setVehicleId] = useState<string>('');
  const [vehicleNumber, setVehicleNumber] = useState<string>('');
  const [driverId, setDriverId] = useState<string>('');
  const [driverName, setDriverName] = useState<string>('');

  // Inward Section
  const [supplierPartyId, setSupplierPartyId] = useState('');
  const [inwardDate, setInwardDate] = useState(getTodayISO());
  const [itemId, setItemId] = useState('');
  const [unit, setUnit] = useState('TON');
  const [quantity, setQuantity] = useState<number>(0);
  const [inwardRate, setInwardRate] = useState<number>(0);
  const [loadingCharges, setLoadingCharges] = useState<number>(0);
  const [inwardPaymentMode, setInwardPaymentMode] = useState<PaymentMode>('Credit / Pending');

  // Trip Expenses Builder & Table
  const [expensesList, setExpensesList] = useState<DraftExpenseRow[]>([]);
  const [expTopic, setExpTopic] = useState<string>(state.tripExpenseTopics?.[0]?.name || 'Diesel / Fuel');
  const [expAmount, setExpAmount] = useState<number>(0);
  const [expRemark, setExpRemark] = useState('');
  const [expPartyId, setExpPartyId] = useState('');
  const [expPaymentMode, setExpPaymentMode] = useState<PaymentMode>('Cash');

  // Outward Section
  const [customerPartyId, setCustomerPartyId] = useState('');
  const [outwardDate, setOutwardDate] = useState(getTodayISO());
  const [outwardSlipNo, setOutwardSlipNo] = useState('');
  const [outwardRate, setOutwardRate] = useState<number>(0);
  const [outwardPaymentMode, setOutwardPaymentMode] = useState<PaymentMode>('Credit / Pending');
  const [outwardRemarks, setOutwardRemarks] = useState('');

  // Unified items = products (plus fallback to any legacy rawMaterials)
  const items = state.products;
  const suppliers = useMemo(
    () => state.parties.filter((p) => p.type === 'Supplier' || p.type === 'Both' || p.isSelf),
    [state.parties]
  );
  const customers = useMemo(
    () => state.parties.filter((p) => p.type === 'Customer' || p.type === 'Both' || p.isSelf),
    [state.parties]
  );
  const drivers = state.drivers || [];
  const expenseTopics = state.tripExpenseTopics || [];
  const unitOptions = useMemo(() => {
    const base = ['KG', 'TON', 'NOS', 'PCS', 'Bricks'];
    const custom = state.settings.productUnits || [];
    return Array.from(new Set([...base, ...custom]));
  }, [state.settings.productUnits]);

  const selectedItemObj = items.find((i) => i.id === itemId) || state.rawMaterials.find((r) => r.id === itemId);
  const resolvedItemName = selectedItemObj?.name || '';

  const inwardTotal = useMemo(
    () => Math.round(((Number(quantity) || 0) * (Number(inwardRate) || 0) + (Number(loadingCharges) || 0)) * 100) / 100,
    [quantity, inwardRate, loadingCharges]
  );
  const outwardTotal = useMemo(
    () => Math.round((Number(quantity) || 0) * (Number(outwardRate) || 0) * 100) / 100,
    [quantity, outwardRate]
  );
  const totalTripExpense = useMemo(
    () => Math.round(expensesList.reduce((s, e) => s + (Number(e.amount) || 0), 0) * 100) / 100,
    [expensesList]
  );

  const resetForm = (targetBook?: string) => {
    const b = targetBook || bookNo || '26-27';
    setEditingTrip(null);
    setBookNo(b);
    setTripNo(getNextTripNo(b));
    setInwardSlipNo('');
    const firstVeh = state.vehicles[0];
    setVehicleId(firstVeh?.id || '');
    setVehicleNumber(firstVeh?.vehicleNumber || '');
    const firstDrv = drivers[0];
    setDriverId(firstDrv?.id || '');
    setDriverName(firstDrv?.name || '');

    setSupplierPartyId('');
    const today = getTodayISO();
    setInwardDate(today);
    const firstItem = items[0];
    setItemId(firstItem?.id || '');
    setUnit(firstItem?.unit || 'TON');
    setQuantity(0);
    setInwardRate(0);
    setLoadingCharges(0);
    setInwardPaymentMode('Credit / Pending');

    setExpensesList([]);
    setExpTopic(expenseTopics[0]?.name || 'Diesel / Fuel');
    setExpAmount(0);
    setExpRemark('');
    setExpPartyId('');
    setExpPaymentMode('Cash');

    setCustomerPartyId('');
    setOutwardDate(today);
    setOutwardSlipNo('');
    setOutwardRate(firstItem?.defaultSellingRate || 0);
    setOutwardPaymentMode('Credit / Pending');
    setOutwardRemarks('');

    setQuickVehOpen(false);
    setQuickDriverOpen(false);
    setQuickItemOpen(false);
    setQuickUnitOpen(false);
    setQuickTopicOpen(false);
  };

  const openNewModal = () => {
    resetForm(BOOK_YEARS.includes(defaultBook) ? defaultBook : '26-27');
    setModalOpen(true);
  };

  const openEditModal = (t: TripEntry) => {
    setEditingTrip(t);
    setBookNo(t.bookNo);
    setTripNo(t.tripNo);
    setInwardSlipNo(t.inwardSlipNo || '');
    setVehicleId(t.vehicleId || '');
    setVehicleNumber(t.vehicleNumber || '');
    setDriverId(t.driverId || '');
    setDriverName(t.driverName || '');

    setSupplierPartyId(t.supplierPartyId || '');
    setInwardDate(t.inwardDate);
    setItemId(t.itemId);
    setUnit(t.unit || 'TON');
    setQuantity(t.quantity);
    setInwardRate(t.inwardRate);
    setLoadingCharges(t.loadingCharges || 0);
    setInwardPaymentMode(t.inwardPaymentMode || 'Credit / Pending');

    setExpensesList(
      (t.expenses || []).map((ex, idx) => ({
        id: ex.id,
        lineNo: ex.lineNo || idx + 1,
        expenseTopic: ex.expenseTopic,
        amount: ex.amount,
        remark: ex.remark || '',
        partyId: ex.partyId || null,
        paymentMode: ex.paymentMode || 'Cash',
      }))
    );
    setExpTopic(expenseTopics[0]?.name || 'Diesel / Fuel');
    setExpAmount(0);
    setExpRemark('');
    setExpPartyId('');
    setExpPaymentMode('Cash');

    setCustomerPartyId(t.customerPartyId || '');
    setOutwardDate(t.outwardDate);
    setOutwardSlipNo(t.outwardSlipNo || '');
    setOutwardRate(t.outwardRate);
    setOutwardPaymentMode(t.outwardPaymentMode || 'Credit / Pending');
    setOutwardRemarks(t.outwardRemarks || '');

    setQuickVehOpen(false);
    setQuickDriverOpen(false);
    setQuickItemOpen(false);
    setQuickUnitOpen(false);
    setQuickTopicOpen(false);
    setModalOpen(true);
  };

  useEffect(() => {
    const n = searchParams.get('new');
    if (n === '1' || n === 'inward' || n === 'outward' || n === 'trip') {
      openNewModal();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams]);

  // Keep tripNo automatically updated when Book No changes in New mode
  const handleBookNoChange = (nextBook: string) => {
    setBookNo(nextBook);
    if (!editingTrip) {
      setTripNo(getNextTripNo(nextBook));
    }
  };

  const handleAddExpenseRow = () => {
    if (!expTopic || expAmount <= 0) {
      addToast({ type: 'warning', title: 'Enter expense topic & amount > 0' });
      return;
    }
    const nextRow: DraftExpenseRow = {
      id: `texp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      lineNo: expensesList.length + 1,
      expenseTopic: expTopic,
      amount: Number(expAmount),
      remark: expRemark.trim(),
      partyId: expPartyId || null,
      paymentMode: expPaymentMode || 'Cash',
    };
    setExpensesList((prev) => [...prev, nextRow]);
    setExpAmount(0);
    setExpRemark('');
  };

  const handleClearExpenseRow = () => {
    setExpAmount(0);
    setExpRemark('');
    setExpPartyId('');
  };

  const handleRemoveExpenseRow = (id: string) => {
    setExpensesList((prev) =>
      prev.filter((r) => r.id !== id).map((r, idx) => ({ ...r, lineNo: idx + 1 }))
    );
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(UPGRADE_SQL_SNIPPET);
      setSqlCopied(true);
      addToast({ type: 'success', title: 'SQL Copied', description: 'Run once in Supabase SQL Editor.' });
      setTimeout(() => setSqlCopied(false), 3000);
    } catch {
      addToast({ type: 'error', title: 'Could not copy SQL automatically' });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierPartyId) {
      addToast({ type: 'error', title: 'Select Supplier Party in Item Inward' });
      return;
    }
    if (!customerPartyId) {
      addToast({ type: 'error', title: 'Select Customer Name in Item Outward' });
      return;
    }
    if (!itemId) {
      addToast({ type: 'error', title: 'Select Item Name' });
      return;
    }
    if (quantity <= 0) {
      addToast({ type: 'error', title: 'Enter Quantity greater than 0' });
      return;
    }

    const payload = {
      bookNo,
      tripNo: Number(tripNo) || 1,
      inwardSlipNo: inwardSlipNo.trim(),
      outwardSlipNo: outwardSlipNo.trim(),
      vehicleId: vehicleId || null,
      vehicleNumber: vehicleNumber.trim(),
      driverId: driverId || null,
      driverName: driverName.trim(),
      supplierPartyId,
      inwardDate,
      itemId,
      unit,
      quantity: Number(quantity),
      inwardRate: Number(inwardRate) || 0,
      loadingCharges: Number(loadingCharges) || 0,
      inwardPaymentMode,
      customerPartyId,
      outwardDate,
      outwardRate: Number(outwardRate) || 0,
      outwardPaymentMode,
      outwardRemarks: outwardRemarks.trim(),
      expenses: expensesList.map((ex, idx) => ({
        id: ex.id,
        lineNo: idx + 1,
        expenseTopic: ex.expenseTopic,
        amount: ex.amount,
        remark: ex.remark,
        partyId: ex.partyId,
        paymentMode: ex.paymentMode,
      })),
    };

    const ok = editingTrip
      ? updateTripEntry(editingTrip.id, payload)
      : createTripEntry(payload);

    if (ok) setModalOpen(false);
  };

  // Filtered Table Rows
  const tripRows = useMemo(() => {
    const partyMap = new Map(state.parties.map((p) => [p.id, p]));
    return (state.tripEntries || [])
      .filter((t) => (bookFilter === 'All' ? true : t.bookNo === bookFilter))
      .map((t) => ({
        t,
        tripCode: `${t.bookNo} / ${String(t.tripNo).padStart(3, '0')}`,
        supplierName: partyMap.get(t.supplierPartyId)?.partyName || 'Unknown',
        supplierSelf: Boolean(partyMap.get(t.supplierPartyId)?.isSelf),
        customerName: partyMap.get(t.customerPartyId)?.partyName || 'Unknown',
        customerSelf: Boolean(partyMap.get(t.customerPartyId)?.isSelf),
      }));
  }, [state.tripEntries, state.parties, bookFilter]);

  const totalSummary = useMemo(() => {
    const totalInward = tripRows.reduce((s, r) => s + r.t.inwardTotal, 0);
    const totalOutward = tripRows.reduce((s, r) => s + r.t.outwardTotal, 0);
    const totalExp = tripRows.reduce((s, r) => s + r.t.totalExpense, 0);
    return { count: tripRows.length, totalInward, totalOutward, totalExp };
  }, [tripRows]);

  type Row = (typeof tripRows)[number];
  const columns: Column<Row>[] = [
    {
      key: 'trip',
      header: 'Book / Trip No',
      sortValue: (r) => `${r.t.bookNo}_${String(r.t.tripNo).padStart(5, '0')}`,
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-extrabold text-[#00254f]">
            Trip #{String(r.t.tripNo).padStart(3, '0')}
            <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
              {r.t.bookNo}
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{formatDate(r.t.inwardDate)}</p>
        </div>
      ),
    },
    {
      key: 'slips',
      header: 'Slip Nos.',
      render: (r) => (
        <div className="text-xs">
          <p className="text-slate-700">In: <span className="font-mono font-semibold">{r.t.inwardSlipNo || '-'}</span></p>
          <p className="text-slate-500">Out: <span className="font-mono font-semibold">{r.t.outwardSlipNo || '-'}</span></p>
        </div>
      ),
    },
    {
      key: 'veh',
      header: 'Gadi & Driver',
      sortValue: (r) => r.t.vehicleNumber,
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono font-bold text-slate-800">{r.t.vehicleNumber || '-'}</p>
          <p className="text-slate-500">{r.t.driverName || '-'}</p>
        </div>
      ),
    },
    {
      key: 'route',
      header: 'Pickup (Supplier) → Drop (Customer)',
      sortValue: (r) => r.supplierName,
      render: (r) => (
        <div className="text-xs space-y-0.5">
          <p className="font-semibold text-slate-800">
            From: {r.supplierName}
            {r.supplierSelf && <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-[#00254f] text-white">SELF</span>}
          </p>
          <p className="font-semibold text-emerald-700">
            To: {r.customerName}
            {r.customerSelf && <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-[#fe7702] text-white">SELF</span>}
          </p>
        </div>
      ),
    },
    {
      key: 'item',
      header: 'Item & Qty',
      sortValue: (r) => r.t.itemName,
      render: (r) => (
        <div>
          <p className="text-xs font-bold text-slate-900">{r.t.itemName}</p>
          <p className="text-xs text-slate-500">
            {formatNumber(r.t.quantity, 2)} {r.t.unit}
          </p>
        </div>
      ),
    },
    {
      key: 'inward',
      header: 'Inward Amt',
      align: 'right',
      sortValue: (r) => r.t.inwardTotal,
      render: (r) => (
        <div className="text-right">
          <p className="text-xs font-bold text-slate-900">{formatINR(r.t.inwardTotal)}</p>
          <p className="text-[10px] text-slate-500">{r.t.inwardPaymentMode}</p>
        </div>
      ),
    },
    {
      key: 'exp',
      header: 'Trip Exp.',
      align: 'right',
      sortValue: (r) => r.t.totalExpense,
      render: (r) => (
        <div className="text-right">
          <p className="text-xs font-bold text-rose-600">{formatINR(r.t.totalExpense)}</p>
          <p className="text-[10px] text-slate-400">{r.t.expenses.length} items</p>
        </div>
      ),
    },
    {
      key: 'outward',
      header: 'Outward Amt',
      align: 'right',
      sortValue: (r) => r.t.outwardTotal,
      render: (r) => (
        <div className="text-right">
          <p className="text-xs font-bold text-emerald-700">{formatINR(r.t.outwardTotal)}</p>
          <p className="text-[10px] text-slate-500">{r.t.outwardPaymentMode}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => openEditModal(r.t)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
            title="Edit Trip"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Trip Entry',
                message: `Delete Trip #${String(r.t.tripNo).padStart(3, '0')} (${r.t.bookNo}) and its linked bills/invoices/expenses?`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteTripEntry(r.t.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Delete Trip"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ArrowLeftRight className="w-6 h-6 text-[#fe7702]" />
            Item Inward-Outward Register
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Single unified trip entry combining Supplier Pickup (Inward), Vehicle &amp; Trip Expenses, and Customer Drop (Outward) — synced directly in Supabase DB.
          </p>
        </div>
        <button
          onClick={openNewModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00254f] hover:bg-[#001d3f] text-white text-sm font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4 text-[#fe7702]" /> New Item Inward-Outward
        </button>
      </div>

      {/* 1-Time Migration Banner if new tables aren't created in Supabase yet */}
      {!tripsSchemaReady && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 space-y-1">
              <p className="font-bold text-sm">Supabase Database Migration Required (Drivers, Trips &amp; Topics)</p>
              <p>
                Entries direct DB me save karne ke liye ek baar ye SQL copy karke Supabase SQL Editor me run karein (`drivers`, `trip_expense_topics`, `trip_entries`, `trip_expenses`), phir <strong>Verify DB Sync</strong> click karein.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00254f] hover:bg-[#001d3f] text-white text-xs font-bold"
            >
              {sqlCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#fe7702]" />}
              {sqlCopied ? 'SQL Copied!' : 'Copy Upgrade SQL'}
            </button>
            <button
              type="button"
              onClick={() => void refreshFromDatabase(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Verify DB Sync
            </button>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Trips Logged</p>
          <p className="text-2xl font-extrabold text-[#00254f] mt-1">{totalSummary.count}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Inward Value</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{formatINR(totalSummary.totalInward)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Trip Expenses</p>
          <p className="text-2xl font-extrabold text-rose-600 mt-1">{formatINR(totalSummary.totalExp)}</p>
        </div>
        <div className="bg-[#00254f] rounded-2xl p-4 text-white shadow-xs">
          <p className="text-xs font-semibold text-slate-300">Total Outward Sales</p>
          <p className="text-2xl font-extrabold text-[#fe7702] mt-1">{formatINR(totalSummary.totalOutward)}</p>
        </div>
      </div>

      {/* Main Trips DataTable */}
      <DataTable
        data={tripRows}
        columns={columns}
        keyField={(r) => r.t.id}
        dateAccessor={(r) => r.t.inwardDate}
        onRowClick={(r) => openEditModal(r.t)}
        searchPlaceholder="Search trip no, slip no, gadi no, driver, supplier, customer, item..."
        searchFilter={(r, q) =>
          String(r.t.tripNo).padStart(3, '0').includes(q) ||
          r.t.bookNo.toLowerCase().includes(q) ||
          r.t.inwardSlipNo.toLowerCase().includes(q) ||
          r.t.outwardSlipNo.toLowerCase().includes(q) ||
          r.t.vehicleNumber.toLowerCase().includes(q) ||
          r.t.driverName.toLowerCase().includes(q) ||
          r.t.itemName.toLowerCase().includes(q) ||
          r.supplierName.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q)
        }
        filters={
          <select
            value={bookFilter}
            onChange={(e) => setBookFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
          >
            <option value="All">All Book Years</option>
            {BOOK_YEARS.map((y) => (
              <option key={y} value={y}>
                Book {y}
              </option>
            ))}
          </select>
        }
      />

      {/* ===================== UNIFIED ITEM INWARD-OUTWARD MODAL ===================== */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingTrip
            ? `Item Inward-Outward — Edit Trip #${editingTrip.bookNo}/${String(editingTrip.tripNo).padStart(3, '0')}`
            : 'Item Inward-Outward'
        }
        maxWidth="5xl"
      >
        <form onSubmit={handleSave} className="space-y-2">
          {!tripsSchemaReady && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-950 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  1-Time DB Setup Baaki Hai (`drivers` / `trip_entries` tables missing) — Copy karke Supabase SQL Editor me Run karein:
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#00254f] text-white font-bold"
                >
                  {sqlCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-[#fe7702]" />}
                  {sqlCopied ? 'Copied!' : 'Copy SQL'}
                </button>
                <a
                  href="https://supabase.com/dashboard/project/fvwhtzxqsnkvlskewwfo/sql/new"
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-[#fe7702] text-white font-bold"
                >
                  Open SQL Editor
                </a>
                <button
                  type="button"
                  onClick={() => void refreshFromDatabase(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold"
                >
                  <RefreshCw className="w-3 h-3" /> Verify Sync
                </button>
              </div>
            </div>
          )}
          {/* Top Two-Column Split matching desktop ERP screenshot: Left Form + Right Trip Expenses Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* LEFT 8 COLS */}
            <div className="lg:col-span-8 space-y-2">
              {/* Row 1: Book No, Trip No, Inward Slip No, Gadi Num, Driver Name */}
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 p-2 rounded-xl bg-[#eff4fa]/70 border border-slate-200">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Book No :</label>
                  <select
                    value={bookNo}
                    onChange={(e) => handleBookNoChange(e.target.value)}
                    disabled={Boolean(editingTrip)}
                    className="w-full px-2 py-1 text-xs font-bold bg-white border border-slate-200 rounded-lg"
                  >
                    {BOOK_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-slate-700">Trip No :</label>
                    <span className="text-[10px] font-mono font-bold text-[#00254f]">#{String(tripNo || 1).padStart(3, '0')}</span>
                  </div>
                  <input
                    type="number"
                    min={1}
                    required
                    value={tripNo}
                    onChange={(e) => setTripNo(Number(e.target.value))}
                    readOnly={!editingTrip}
                    title="Auto increments from 001 per Book No"
                    className="w-full px-2 py-1 text-xs font-mono font-extrabold text-[#00254f] bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Inward Slip No :</label>
                  <input
                    value={inwardSlipNo}
                    onChange={(e) => setInwardSlipNo(e.target.value)}
                    placeholder="Slip No."
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-slate-700">Gadi Num :</label>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickVehOpen((v) => !v);
                        setQuickDriverOpen(false);
                      }}
                      className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      {quickVehOpen ? 'Close' : '+ Add Vehicle'}
                    </button>
                  </div>
                  <select
                    value={vehicleId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setVehicleId(id);
                      const v = state.vehicles.find((x) => x.id === id);
                      setVehicleNumber(v?.vehicleNumber || '');
                    }}
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg font-mono font-semibold"
                  >
                    <option value="">-- Select Gadi --</option>
                    {state.vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vehicleNumber} ({v.vehicleName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-slate-700">Driver Name :</label>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickDriverOpen((v) => !v);
                        setQuickVehOpen(false);
                      }}
                      className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      {quickDriverOpen ? 'Close' : '+ Add Driver'}
                    </button>
                  </div>
                  <select
                    value={driverId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setDriverId(id);
                      const d = drivers.find((x) => x.id === id);
                      setDriverName(d?.name || '');
                    }}
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg font-medium"
                  >
                    <option value="">-- Select Driver --</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} {d.mobile ? `(${d.mobile})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Inline Quick Add Vehicle */}
              {quickVehOpen && (
                <div className="p-2 bg-blue-50 border border-blue-200 rounded-xl flex flex-wrap items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-700 shrink-0" />
                  <input
                    value={quickVehNum}
                    onChange={(e) => setQuickVehNum(e.target.value.toUpperCase())}
                    placeholder="Gadi No * (GJ-16-XX-0000)"
                    className="px-2.5 py-1 text-xs bg-white border border-blue-200 rounded-lg uppercase font-mono flex-1 min-w-[140px]"
                    autoFocus
                  />
                  <input
                    value={quickVehName}
                    onChange={(e) => setQuickVehName(e.target.value)}
                    placeholder="Vehicle Model (e.g. Hyva / Tractor)"
                    className="px-2.5 py-1 text-xs bg-white border border-blue-200 rounded-lg flex-1 min-w-[130px]"
                  />
                  <select
                    value={quickVehType}
                    onChange={(e) => setQuickVehType(e.target.value as VehicleType)}
                    className="px-2 py-1 text-xs bg-white border border-blue-200 rounded-lg"
                  >
                    <option value="Own">Own</option>
                    <option value="Hired">Hired</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!quickVehNum.trim()) return;
                      const created = addVehicle({
                        vehicleName: quickVehName.trim() || 'Transport Vehicle',
                        vehicleNumber: quickVehNum.trim().toUpperCase(),
                        owner: state.settings.businessName,
                        type: quickVehType,
                        purchaseCost: 0,
                        additionalCost: 0,
                        status: 'Active',
                      });
                      setVehicleId(created.id);
                      setVehicleNumber(created.vehicleNumber);
                      setQuickVehNum('');
                      setQuickVehName('');
                      setQuickVehOpen(false);
                    }}
                    className="px-3 py-1 bg-[#00254f] text-white text-xs font-bold rounded-lg"
                  >
                    Save Vehicle
                  </button>
                </div>
              )}

              {/* Inline Quick Add Driver */}
              {quickDriverOpen && (
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center gap-2">
                  <User className="w-4 h-4 text-emerald-700 shrink-0" />
                  <input
                    value={quickDriverName}
                    onChange={(e) => setQuickDriverName(e.target.value)}
                    placeholder="Driver Full Name *"
                    className="px-2.5 py-1 text-xs bg-white border border-emerald-200 rounded-lg flex-1 min-w-[150px]"
                    autoFocus
                  />
                  <input
                    value={quickDriverMobile}
                    onChange={(e) => setQuickDriverMobile(e.target.value)}
                    placeholder="Mobile (Optional)"
                    className="px-2.5 py-1 text-xs bg-white border border-emerald-200 rounded-lg w-36"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!quickDriverName.trim()) return;
                      const created = addDriver({
                        name: quickDriverName.trim(),
                        mobile: quickDriverMobile.trim(),
                        status: 'Active',
                      });
                      if (created) {
                        setDriverId(created.id);
                        setDriverName(created.name);
                        setQuickDriverName('');
                        setQuickDriverMobile('');
                        setQuickDriverOpen(false);
                      }
                    }}
                    className="px-3 py-1 bg-emerald-700 text-white text-xs font-bold rounded-lg"
                  >
                    Save Driver
                  </button>
                </div>
              )}

              {/* ==================== ITEM INWARD SECTION ==================== */}
              <div className="p-2.5 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#00254f]">
                    Item Inward (Pickup / Supplier)
                  </span>
                  <span className="text-[11px] text-slate-400">Select Self when dispatching own stock</span>
                </div>

                {/* Party Name & Date */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-8">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-slate-600">Party Name (Supplier) *</label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const selfP = ensureSelfParty();
                            setSupplierPartyId(selfP.id);
                          }}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#00254f] text-white hover:bg-[#001d3f]"
                        >
                          Use Self (Flyash Bricks)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPartyModalType('Supplier');
                            setPartyModalTarget('supplier');
                            setPartyModalOpen(true);
                          }}
                          className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                        >
                          + Add Supplier
                        </button>
                      </div>
                    </div>
                    <select
                      required
                      value={supplierPartyId}
                      onChange={(e) => setSupplierPartyId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
                    >
                      <option value="">-- Select Supplier Party --</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.partyName} {s.isSelf ? '(SELF)' : `(${s.type})`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date *</label>
                    <input
                      type="date"
                      required
                      value={inwardDate}
                      onChange={(e) => setInwardDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                {/* Item Name, Unit, Qnty, Rate, Loading, Total, Payment */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                  <div className="col-span-2 sm:col-span-3">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-slate-600">Item Name *</label>
                      <button
                        type="button"
                        onClick={() => setQuickItemOpen((v) => !v)}
                        className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                      >
                        {quickItemOpen ? 'Close' : '+ Add Item'}
                      </button>
                    </div>
                    <select
                      required
                      value={itemId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setItemId(id);
                        const found = items.find((i) => i.id === id);
                        if (found) {
                          setUnit(found.unit || 'TON');
                          if (found.defaultSellingRate > 0) setOutwardRate(found.defaultSellingRate);
                        }
                      }}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
                    >
                      <option value="">-- Select Item --</option>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name} ({it.unit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-slate-600">Unit *</label>
                      <button
                        type="button"
                        onClick={() => setQuickUnitOpen((v) => !v)}
                        className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                      >
                        + Add Unit
                      </button>
                    </div>
                    <select
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-semibold"
                    >
                      {unitOptions.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qnty *</label>
                    <input
                      type="number"
                      required
                      min={0.01}
                      step="any"
                      value={quantity || ''}
                      onChange={(e) => setQuantity(Number(e.target.value))}
                      placeholder="0"
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-bold"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Rate</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={inwardRate || ''}
                      onChange={(e) => setInwardRate(Number(e.target.value))}
                      placeholder="0"
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-semibold"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Loading</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={loadingCharges || ''}
                      onChange={(e) => setLoadingCharges(Number(e.target.value))}
                      placeholder="0"
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Total</label>
                    <div className="px-2.5 py-1.5 text-xs font-extrabold bg-slate-100 border border-slate-200 rounded-lg text-[#00254f] tabular-nums">
                      {formatINR(inwardTotal, true)}
                    </div>
                  </div>

                  <div className="col-span-2 sm:col-span-2">
                    <PaymentModeSelector
                      label="Payment"
                      value={inwardPaymentMode}
                      onChange={(m) => setInwardPaymentMode(m)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
                    />
                  </div>
                </div>

                {/* Inline Add Item Drawer */}
                {quickItemOpen && (
                  <div className="p-2 bg-blue-50/80 border border-blue-200 rounded-lg flex flex-wrap items-center gap-2">
                    <input
                      value={quickItemName}
                      onChange={(e) => setQuickItemName(e.target.value)}
                      placeholder="Item Name * (e.g. Flyash, Cement, Bricks 9x4x3)"
                      className="px-2.5 py-1 text-xs bg-white border border-blue-200 rounded-lg flex-1 min-w-[180px]"
                      autoFocus
                    />
                    <select
                      value={quickItemUnit}
                      onChange={(e) => setQuickItemUnit(e.target.value)}
                      className="px-2 py-1 text-xs bg-white border border-blue-200 rounded-lg"
                    >
                      {unitOptions.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={quickItemRate || ''}
                      onChange={(e) => setQuickItemRate(Number(e.target.value))}
                      placeholder="Default Rate"
                      className="px-2 py-1 text-xs bg-white border border-blue-200 rounded-lg w-24"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!quickItemName.trim()) return;
                        const code = `ITM-${String(items.length + 1).padStart(3, '0')}`;
                        const rUnit: SalesRateUnit =
                          quickItemUnit === 'TON' ? 'Per TON' : quickItemUnit === 'KG' ? 'Per KG' : quickItemUnit === 'NOS' ? 'Per NOS' : 'Per Unit';
                        const created = addProduct({
                          code,
                          name: quickItemName.trim(),
                          category: 'Unified Item',
                          unit: quickItemUnit,
                          openingStock: 0,
                          minStock: 0,
                          defaultSellingRate: Number(quickItemRate) || 0,
                          defaultRateUnit: rUnit,
                          status: 'Active',
                        });
                        setItemId(created.id);
                        setUnit(created.unit);
                        if (created.defaultSellingRate > 0) setOutwardRate(created.defaultSellingRate);
                        setQuickItemName('');
                        setQuickItemRate(0);
                        setQuickItemOpen(false);
                      }}
                      className="px-3 py-1 bg-[#00254f] text-white text-xs font-bold rounded-lg"
                    >
                      Save Item
                    </button>
                  </div>
                )}

                {/* Inline Add Unit Drawer */}
                {quickUnitOpen && (
                  <div className="p-2 bg-indigo-50/80 border border-indigo-200 rounded-lg flex items-center gap-2">
                    <input
                      value={quickUnitName}
                      onChange={(e) => setQuickUnitName(e.target.value.toUpperCase())}
                      placeholder="New Unit (e.g. BRASS, BAG, CFT, MT)"
                      className="px-2.5 py-1 text-xs bg-white border border-indigo-200 rounded-lg flex-1 uppercase"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = quickUnitName.trim().toUpperCase();
                        if (!clean) return;
                        addItemUnit(clean);
                        setUnit(clean);
                        setQuickUnitName('');
                        setQuickUnitOpen(false);
                      }}
                      className="px-3 py-1 bg-indigo-700 text-white text-xs font-bold rounded-lg"
                    >
                      Save Unit
                    </button>
                  </div>
                )}
              </div>

              {/* ==================== TRIP EXPENSES INPUT ROW ==================== */}
              <div className="p-2.5 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#fe7702]">
                    Trip Expenses
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickTopicOpen((v) => !v)}
                    className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                  >
                    {quickTopicOpen ? 'Close Topic Form' : '+ Add Expense Topic'}
                  </button>
                </div>

                {quickTopicOpen && (
                  <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2">
                    <input
                      value={quickTopicName}
                      onChange={(e) => setQuickTopicName(e.target.value)}
                      placeholder="New Expense Topic (e.g. Weighbridge / Kata, Border Entry, Tea)"
                      className="px-2.5 py-1 text-xs bg-white border border-amber-300 rounded-lg flex-1"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!quickTopicName.trim()) return;
                        const created = addTripExpenseTopic(quickTopicName.trim());
                        if (created) {
                          setExpTopic(created.name);
                          setQuickTopicName('');
                          setQuickTopicOpen(false);
                        }
                      }}
                      className="px-3 py-1 bg-[#fe7702] text-white text-xs font-bold rounded-lg"
                    >
                      Save Topic
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">No</label>
                    <input
                      readOnly
                      value={expensesList.length + 1}
                      className="w-full px-2 py-1.5 text-xs font-mono font-bold text-center bg-slate-100 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Expenses Detail</label>
                    <select
                      value={expTopic}
                      onChange={(e) => setExpTopic(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
                    >
                      {expenseTopics.map((tp) => (
                        <option key={tp.id} value={tp.name}>
                          {tp.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Amount</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={expAmount || ''}
                      onChange={(e) => setExpAmount(Number(e.target.value))}
                      placeholder="0"
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Remark</label>
                    <input
                      value={expRemark}
                      onChange={(e) => setExpRemark(e.target.value)}
                      placeholder="Note"
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Party Name</label>
                    <select
                      value={expPartyId}
                      onChange={(e) => setExpPartyId(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">-- Optional --</option>
                      {state.parties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.partyName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <PaymentModeSelector
                      label="Payment"
                      value={expPaymentMode}
                      onChange={(m) => setExpPaymentMode(m)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleClearExpenseRow}
                    className="px-3 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    Cancel Row
                  </button>
                  <button
                    type="button"
                    onClick={handleAddExpenseRow}
                    className="px-4 py-1 text-xs font-bold text-white bg-[#fe7702] hover:bg-[#e56800] rounded-lg shadow-2xs"
                  >
                    + Add Expense
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT 4 COLS: LIVE TRIP EXPENSES GRID + TOTAL */}
            <div className="lg:col-span-4 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-3 py-2 bg-[#00254f] text-white text-xs font-bold flex items-center justify-between">
                <span>Trip Expenses List</span>
                <span className="text-[11px] font-normal text-slate-300">{expensesList.length} rows</span>
              </div>
              <div className="flex-1 min-h-[180px] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                      <th className="px-2 py-1.5">#</th>
                      <th className="px-2 py-1.5">Expenses</th>
                      <th className="px-2 py-1.5 text-right">Amount</th>
                      <th className="px-2 py-1.5">Party</th>
                      <th className="px-2 py-1.5">Pay</th>
                      <th className="px-1.5 py-1.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expensesList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-8 text-center text-[11px] text-slate-400">
                          No trip expenses added yet. Use the row on the left and click <strong>+ Add Expense</strong>.
                        </td>
                      </tr>
                    ) : (
                      expensesList.map((ex, idx) => {
                        const partyName = ex.partyId
                          ? state.parties.find((p) => p.id === ex.partyId)?.partyName || '-'
                          : '-';
                        return (
                          <tr key={ex.id} className="hover:bg-slate-50">
                            <td className="px-2 py-1.5 font-mono text-slate-500">{idx + 1}</td>
                            <td className="px-2 py-1.5">
                              <p className="font-semibold text-slate-800">{ex.expenseTopic}</p>
                              {ex.remark && <p className="text-[10px] text-slate-400">{ex.remark}</p>}
                            </td>
                            <td className="px-2 py-1.5 text-right font-bold text-rose-600 tabular-nums">
                              {formatNumber(ex.amount, 2)}
                            </td>
                            <td className="px-2 py-1.5 text-[11px] text-slate-600 truncate max-w-[80px]">
                              {partyName}
                            </td>
                            <td className="px-2 py-1.5 text-[11px] text-slate-600">{ex.paymentMode}</td>
                            <td className="px-1.5 py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveExpenseRow(ex.id)}
                                className="p-0.5 rounded text-slate-400 hover:text-rose-600"
                                title="Remove expense"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Total :</span>
                <span className="text-sm font-extrabold text-[#00254f] tabular-nums">
                  {formatINR(totalTripExpense, true)}
                </span>
              </div>
            </div>
          </div>

          {/* ==================== ITEM OUTWARD SECTION (BOTTOM FULL WIDTH) ==================== */}
          <div className="p-2 rounded-xl border border-slate-200 bg-emerald-50/30 space-y-1.5">
            <div className="flex items-center justify-between border-b border-emerald-200/60 pb-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                Item Outward (Drop / Customer)
              </span>
              <span className="text-[11px] text-slate-500">
                Select Self when material arrives at our own factory
              </span>
            </div>

            {/* Row 1: Customer Name, Date, Outward Slip No */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-6">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold text-slate-600">Customer Name *</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const selfP = ensureSelfParty();
                        setCustomerPartyId(selfP.id);
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#fe7702] text-white hover:bg-[#e56800]"
                    >
                      Use Self (Flyash Bricks)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPartyModalType('Customer');
                        setPartyModalTarget('customer');
                        setPartyModalOpen(true);
                      }}
                      className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      + Add Customer
                    </button>
                  </div>
                </div>
                <select
                  required
                  value={customerPartyId}
                  onChange={(e) => setCustomerPartyId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
                >
                  <option value="">-- Select Customer Party --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.partyName} {c.isSelf ? '(SELF)' : `(${c.type})`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={outwardDate}
                  onChange={(e) => setOutwardDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Outward Slip No :</label>
                <input
                  value={outwardSlipNo}
                  onChange={(e) => setOutwardSlipNo(e.target.value)}
                  placeholder="Slip No."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Row 2: Locked Item, Qty, Unit + Outward Rate, Total Amt, Payment, Remark */}
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  Item Name <Lock className="w-2.5 h-2.5 text-slate-400" />
                </label>
                <input
                  readOnly
                  value={resolvedItemName || '-- Same as Inward --'}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-semibold cursor-not-allowed"
                />
              </div>

              <div className="sm:col-span-1">
                <label className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  Qty <Lock className="w-2.5 h-2.5 text-slate-400" />
                </label>
                <input
                  readOnly
                  value={quantity || 0}
                  className="w-full px-2 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-bold cursor-not-allowed"
                />
              </div>

              <div className="sm:col-span-1">
                <label className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  Unit <Lock className="w-2.5 h-2.5 text-slate-400" />
                </label>
                <input
                  readOnly
                  value={unit}
                  className="w-full px-2 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-semibold cursor-not-allowed"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Rate (Selling) *</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={outwardRate || ''}
                  onChange={(e) => setOutwardRate(Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-bold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Total Amt.</label>
                <div className="px-2.5 py-1.5 text-xs font-extrabold bg-[#00254f] text-[#fe7702] rounded-lg tabular-nums">
                  {formatINR(outwardTotal, true)}
                </div>
              </div>

              <div className="sm:col-span-2">
                <PaymentModeSelector
                  label="Payment"
                  value={outwardPaymentMode}
                  onChange={(m) => setOutwardPaymentMode(m)}
                  className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
                />
              </div>

              <div className="col-span-2 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Remark</label>
                <input
                  value={outwardRemarks}
                  onChange={(e) => setOutwardRemarks(e.target.value)}
                  placeholder="Delivery note / site..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Bottom Action Bar matching screenshot: Save | Delete | Cancel | Exit */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="submit"
              className="px-6 py-2 text-xs font-bold text-white bg-[#00254f] hover:bg-[#001d3f] rounded-xl shadow-xs transition-colors"
            >
              {editingTrip ? 'Update & Save' : 'Save'}
            </button>
            {editingTrip && (
              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: 'Delete Trip Entry',
                    message: `Delete Trip #${String(editingTrip.tripNo).padStart(3, '0')} (${editingTrip.bookNo})?`,
                    confirmLabel: 'Delete',
                    danger: true,
                    onConfirm: () => {
                      deleteTripEntry(editingTrip.id);
                      setModalOpen(false);
                    },
                  })
                }
                className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors"
              >
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={() => resetForm(bookNo)}
              className="px-5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Cancel (Reset)
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-5 py-2 text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
            >
              Exit
            </button>
          </div>
        </form>
      </Modal>

      {/* Reusable Party Form Modal */}
      <PartyFormModal
        open={partyModalOpen}
        onClose={() => setPartyModalOpen(false)}
        defaultType={partyModalType}
        onCreated={(p) => {
          if (partyModalTarget === 'supplier') setSupplierPartyId(p.id);
          else if (partyModalTarget === 'customer') setCustomerPartyId(p.id);
          else setExpPartyId(p.id);
        }}
      />
    </div>
  );
};
