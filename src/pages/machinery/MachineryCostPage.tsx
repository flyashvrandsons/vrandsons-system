import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Wrench,
  Plus,
  Pencil,
  Trash2,
  Cog,
  IndianRupee,
  AlertTriangle,
  Copy,
  RefreshCw,
  Check,
  Calendar,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Machine, MachineryCost, MachineryCostCategory, PaymentMode } from '../../types/erp';
import { getMachineStats } from '../../utils/calculations';
import { formatDate, formatINR, getTodayISO } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { PaymentModeSelector } from '../../components/ui/PaymentModeSelector';

const DEFAULT_MACHINE_CATEGORIES = [
  'Brick Press',
  'Pan Mixer',
  'Conveyor Belt',
  'Loader / JCB',
  'Generator / DG',
  'Curing / Boiler',
  'Electrical Panel',
  'Other',
];

const DEFAULT_COST_CATEGORIES: string[] = [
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

const MACHINERY_MIGRATION_SQL = `CREATE TABLE IF NOT EXISTS machines (
    id TEXT PRIMARY KEY,
    machine_code TEXT UNIQUE NOT NULL,
    machine_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Production Machine',
    serial_number TEXT DEFAULT '',
    manufacturer TEXT DEFAULT '',
    purchase_date DATE,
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

CREATE INDEX IF NOT EXISTS idx_machines_purchase_date ON machines(purchase_date);
CREATE INDEX IF NOT EXISTS idx_machinery_costs_machine_id ON machinery_costs(machine_id);
CREATE INDEX IF NOT EXISTS idx_machinery_costs_date ON machinery_costs(date);

ALTER TABLE machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE machinery_costs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access policy" ON machines;
CREATE POLICY "Public full access policy" ON machines FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public full access policy" ON machinery_costs;
CREATE POLICY "Public full access policy" ON machinery_costs FOR ALL USING (true) WITH CHECK (true);

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE machines;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE machinery_costs;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE machines ALTER COLUMN purchase_date DROP NOT NULL;
ALTER TABLE business_settings ADD COLUMN IF NOT EXISTS machine_categories JSONB DEFAULT '["Brick Press", "Pan Mixer", "Conveyor Belt", "Loader / JCB", "Generator / DG", "Curing / Boiler", "Electrical Panel", "Other"]'::jsonb;`;

export const MachineryCostPage: React.FC = () => {
  const {
    state,
    machinerySchemaReady,
    refreshFromDatabase,
    addMachine,
    updateMachine,
    deleteMachine,
    addMachineryCost,
    updateMachineryCost,
    deleteMachineryCost,
    addMachineCategory,
    deleteMachineCategory,
    addMachineryCostCategory,
    deleteMachineryCostCategory,
    requestConfirm,
    addToast,
  } = useERP();

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'machines' | 'costs'>('machines');
  const [sqlCopied, setSqlCopied] = useState(false);

  // Filters for Maintenance & Cost logs
  const [machineFilter, setMachineFilter] = useState('All');
  const [catFilter, setCatFilter] = useState('All');

  // Machine Add/Edit Modal State
  const [machineModalOpen, setMachineModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<Machine | null>(null);
  const [mName, setMName] = useState('');
  const [mCategory, setMCategory] = useState('Brick Press');
  const [mPurchaseDate, setMPurchaseDate] = useState('');
  const [mPurchaseCost, setMPurchaseCost] = useState<number>(0);
  const [mRemarks, setMRemarks] = useState('');
  const [catPopoverOpen, setCatPopoverOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const machineCategories = useMemo(
    () =>
      state.settings.machineCategories?.length
        ? state.settings.machineCategories
        : DEFAULT_MACHINE_CATEGORIES,
    [state.settings.machineCategories]
  );

  // Maintenance / Cost Modal State
  const [costModalOpen, setCostModalOpen] = useState(false);
  const [editingCost, setEditingCost] = useState<MachineryCost | null>(null);
  const [cDate, setCDate] = useState(getTodayISO());
  const [cMachineId, setCMachineId] = useState('');
  const [cCategory, setCCategory] = useState<MachineryCostCategory>('Maintenance');
  const [cDescription, setCDescription] = useState('');
  const [cAmount, setCAmount] = useState<number>(0);
  const [cPaymentMode, setCPaymentMode] = useState<PaymentMode>('Cash');
  const [cRemarks, setCRemarks] = useState('');
  const [costCatPopoverOpen, setCostCatPopoverOpen] = useState(false);
  const [newCostCatName, setNewCostCatName] = useState('');

  const costCategories = useMemo(
    () =>
      state.settings.machineryCostCategories?.length
        ? state.settings.machineryCostCategories
        : DEFAULT_COST_CATEGORIES,
    [state.settings.machineryCostCategories]
  );

  const machines = state.machines || [];
  const machineryCosts = state.machineryCosts || [];

  const openNewMachine = () => {
    setEditingMachine(null);
    setMName('');
    setMCategory(machineCategories[0] || 'Brick Press');
    setMPurchaseDate('');
    setMPurchaseCost(0);
    setMRemarks('');
    setCatPopoverOpen(false);
    setNewCategoryName('');
    setMachineModalOpen(true);
  };

  const openEditMachine = (m: Machine) => {
    setEditingMachine(m);
    setMName(m.machineName);
    setMCategory(m.category || machineCategories[0] || 'Brick Press');
    setMPurchaseDate(m.purchaseDate || '');
    setMPurchaseCost(m.purchaseCost || 0);
    setMRemarks(m.remarks || '');
    setCatPopoverOpen(false);
    setNewCategoryName('');
    setMachineModalOpen(true);
  };

  const handleAddCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    addMachineCategory(trimmed);
    setMCategory(trimmed);
    setNewCategoryName('');
    setCatPopoverOpen(false);
  };

  const handleDeleteCategory = (catToDelete: string) => {
    if (machineCategories.length <= 1) return;
    const remaining = machineCategories.filter((c) => c !== catToDelete);
    deleteMachineCategory(catToDelete);
    if (mCategory === catToDelete && remaining.length > 0) {
      setMCategory(remaining[0]);
    }
  };

  const openNewCost = (preselectedMachineId?: string) => {
    setEditingCost(null);
    setCDate(getTodayISO());
    setCMachineId(preselectedMachineId || machines[0]?.id || '');
    setCCategory(costCategories[0] || 'Maintenance');
    setCDescription('');
    setCAmount(0);
    setCPaymentMode('Cash');
    setCRemarks('');
    setCostCatPopoverOpen(false);
    setNewCostCatName('');
    setCostModalOpen(true);
  };

  const openEditCost = (c: MachineryCost) => {
    setEditingCost(c);
    setCDate(c.date);
    setCMachineId(c.machineId);
    setCCategory(c.category);
    setCDescription(c.description);
    setCAmount(c.amount);
    setCPaymentMode(c.paymentMode || 'Cash');
    setCRemarks(c.remarks || '');
    setCostCatPopoverOpen(false);
    setNewCostCatName('');
    setCostModalOpen(true);
  };

  const handleAddCostCategory = () => {
    const trimmed = newCostCatName.trim();
    if (!trimmed) return;
    addMachineryCostCategory(trimmed);
    setCCategory(trimmed);
    setNewCostCatName('');
    setCostCatPopoverOpen(false);
  };

  const handleDeleteCostCategory = (catToDelete: string) => {
    if (costCategories.length <= 1) return;
    const remaining = costCategories.filter((c) => c !== catToDelete);
    deleteMachineryCostCategory(catToDelete);
    if (cCategory === catToDelete && remaining.length > 0) {
      setCCategory(remaining[0]);
    }
  };

  useEffect(() => {
    const mode = searchParams.get('new');
    if (mode === 'machine') {
      setActiveTab('machines');
      openNewMachine();
      setSearchParams({});
    } else if (mode === 'cost') {
      setActiveTab('costs');
      openNewCost();
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(MACHINERY_MIGRATION_SQL);
      setSqlCopied(true);
      addToast({
        type: 'success',
        title: 'SQL Copied',
        description: 'Paste in Supabase SQL Editor and click Run.',
      });
      setTimeout(() => setSqlCopied(false), 3000);
    } catch {
      addToast({ type: 'error', title: 'Could not copy SQL automatically' });
    }
  };

  const handleMachineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mName.trim()) return;
    const payload = {
      machineName: mName.trim(),
      category: mCategory,
      manufacturer: editingMachine?.manufacturer || undefined,
      serialNumber: editingMachine?.serialNumber || undefined,
      purchaseDate: mPurchaseDate || '',
      purchaseCost: Number(mPurchaseCost) || 0,
      installationCost: editingMachine?.installationCost || 0,
      status: editingMachine?.status || ('Active' as Machine['status']),
      remarks: mRemarks.trim() || undefined,
    };
    const ok = editingMachine
      ? updateMachine(editingMachine.id, payload)
      : Boolean(addMachine(payload));
    if (ok) setMachineModalOpen(false);
  };

  const handleCostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      machineId: cMachineId || machines[0]?.id || '',
      date: cDate || getTodayISO(),
      category: cCategory || costCategories[0] || 'Maintenance',
      description: cDescription.trim(),
      vendorName: editingCost?.vendorName || undefined,
      billNumber: editingCost?.billNumber || undefined,
      amount: Number(cAmount) || 0,
      paymentMode: cPaymentMode,
      remarks: cRemarks.trim() || undefined,
    };
    const ok = editingCost
      ? updateMachineryCost(editingCost.id, payload)
      : addMachineryCost(payload);
    if (ok) setCostModalOpen(false);
  };

  // Summary metrics
  const totals = useMemo(() => {
    const activeCount = machines.filter((m) => m.status === 'Active').length;
    const capitalTotal = machines.reduce(
      (s, m) => s + (m.purchaseCost || 0) + (m.installationCost || 0),
      0
    );
    const maintenanceTotal = machineryCosts.reduce((s, c) => s + (c.amount || 0), 0);
    return {
      totalMachines: machines.length,
      activeCount,
      capitalTotal,
      maintenanceTotal,
      grandTotal: capitalTotal + maintenanceTotal,
    };
  }, [machines, machineryCosts]);

  const machineRows = useMemo(() => {
    return machines
      .map((m) => getMachineStats(state, m.id)!)
      .filter(Boolean)
      .sort((a, b) => (b.machine.purchaseDate || '').localeCompare(a.machine.purchaseDate || ''));
  }, [machines, state]);

  const costRows = useMemo(() => {
    return machineryCosts
      .filter((c) => (machineFilter === 'All' ? true : c.machineId === machineFilter))
      .filter((c) => (catFilter === 'All' ? true : c.category === catFilter))
      .map((c) => {
        const machine = machines.find((m) => m.id === c.machineId);
        return {
          c,
          machineName: machine?.machineName || 'Unknown Machine',
          machineCode: machine?.machineCode || '-',
        };
      })
      .sort((a, b) => b.c.date.localeCompare(a.c.date));
  }, [machineryCosts, machines, machineFilter, catFilter]);

  type MachineRow = (typeof machineRows)[number];
  const machineColumns: Column<MachineRow>[] = [
    {
      key: 'code',
      header: 'Code',
      sortValue: (r) => r.machine.machineCode,
      render: (r) => <span className="font-mono text-xs font-bold text-[#00254f]">{r.machine.machineCode}</span>,
    },
    {
      key: 'name',
      header: 'Machine & Details',
      sortValue: (r) => r.machine.machineName,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.machine.machineName}</p>
          <p className="text-xs text-slate-500">
            {r.machine.category}
            {r.machine.manufacturer ? ` • ${r.machine.manufacturer}` : ''}
            {r.machine.serialNumber ? ` • S/N: ${r.machine.serialNumber}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Arrival / Purchase',
      sortValue: (r) => r.machine.purchaseDate,
      render: (r) => (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          {r.machine.purchaseDate ? formatDate(r.machine.purchaseDate) : '—'}
        </span>
      ),
    },
    {
      key: 'capital',
      header: 'Purchase + Install',
      align: 'right',
      sortValue: (r) => r.capitalCost,
      render: (r) => (
        <div className="text-xs text-right">
          <p className="font-semibold text-slate-800">{formatINR(r.capitalCost)}</p>
          {r.machine.installationCost > 0 && (
            <p className="text-[11px] text-slate-400">
              Base {formatINR(r.machine.purchaseCost)} + Inst. {formatINR(r.machine.installationCost)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'maint',
      header: 'Maintenance Cost',
      align: 'right',
      sortValue: (r) => r.totalMaintenanceCost,
      render: (r) => (
        <div className="text-xs text-right">
          <p className="font-semibold text-rose-600">{formatINR(r.totalMaintenanceCost)}</p>
          <p className="text-[11px] text-slate-400">{r.maintenanceCount} logs</p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total Cost',
      align: 'right',
      sortValue: (r) => r.totalMachineryCost,
      render: (r) => <span className="font-extrabold text-[#00254f]">{formatINR(r.totalMachineryCost)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.machine.status,
      render: (r) => <StatusBadge status={r.machine.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => openNewCost(r.machine.id)}
            className="px-2 py-1 rounded-lg bg-[#fe7702]/10 text-[#d95f00] hover:bg-[#fe7702]/20 text-[11px] font-bold whitespace-nowrap"
            title="Add Maintenance Cost for this machine"
          >
            + Maint.
          </button>
          <button
            onClick={() => openEditMachine(r.machine)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
            title="Edit Machine"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Machine',
                message: `Delete ${r.machine.machineName} (${r.machine.machineCode})? Machines with linked maintenance entries cannot be deleted.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteMachine(r.machine.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Delete Machine"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  type CostRow = (typeof costRows)[number];
  const costColumns: Column<CostRow>[] = [
    { key: 'date', header: 'Date', sortValue: (r) => r.c.date, render: (r) => formatDate(r.c.date) },
    {
      key: 'machine',
      header: 'Machine',
      sortValue: (r) => r.machineName,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.machineName}</p>
          <p className="text-xs font-mono text-slate-500">{r.machineCode}</p>
        </div>
      ),
    },
    {
      key: 'cat',
      header: 'Category',
      sortValue: (r) => r.c.category,
      render: (r) => (
        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
          {r.c.category}
        </span>
      ),
    },
    {
      key: 'desc',
      header: 'Work / Description',
      render: (r) => (
        <div>
          <p className="text-xs font-semibold text-slate-800">{r.c.description}</p>
          {(r.c.vendorName || r.c.billNumber) && (
            <p className="text-[11px] text-slate-500">
              {r.c.vendorName ? `Technician/Vendor: ${r.c.vendorName}` : ''}
              {r.c.vendorName && r.c.billNumber ? ' • ' : ''}
              {r.c.billNumber ? `Bill: ${r.c.billNumber}` : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'mode',
      header: 'Payment Mode',
      render: (r) => <span className="text-xs font-medium text-slate-600">{r.c.paymentMode}</span>,
    },
    {
      key: 'amt',
      header: 'Amount',
      align: 'right',
      sortValue: (r) => r.c.amount,
      render: (r) => <span className="font-bold text-rose-600">{formatINR(r.c.amount)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => openEditCost(r.c)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
            title="Edit Cost Entry"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Maintenance Entry',
                message: `Delete ${r.c.category} entry of ${formatINR(r.c.amount)}?`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteMachineryCost(r.c.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Delete Cost Entry"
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
            <Wrench className="w-6 h-6 text-[#fe7702]" />
            Machinery Cost & Maintenance
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track arrived factory machines, capital purchase/installation costs, and ongoing repairs or maintenance directly in Supabase DB.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openNewMachine}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00254f] hover:bg-[#001d3f] text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4 text-[#fe7702]" /> Add Machine
          </button>
          <button
            onClick={() => openNewCost()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#fe7702] hover:bg-[#e56800] text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Maintenance Cost
          </button>
        </div>
      </div>

      {/* Database Migration Notice (only if Supabase tables not created yet) */}
      {!machinerySchemaReady && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 space-y-1">
              <p className="font-bold text-sm">Supabase Database Tables Required (1-Time Setup)</p>
              <p>
                Entries local me save nahi ho rahi hain — direct Supabase database (`machines` &amp; `machinery_costs`) me save hongi. Pehli baar setup ke liye SQL copy karke Supabase Dashboard &rarr; SQL Editor me run karein, phir <strong>Verify Sync</strong> dabayein.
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
              {sqlCopied ? 'SQL Copied!' : 'Copy SQL Migration'}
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

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Total Machines</p>
            <p className="text-2xl font-extrabold text-[#00254f] mt-1">{totals.totalMachines}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{totals.activeCount} Active machines</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#00254f] flex items-center justify-center">
            <Cog className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Machine Purchase Cost</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{formatINR(totals.capitalTotal)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Purchase + installation</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Maintenance &amp; Repairs</p>
            <p className="text-2xl font-extrabold text-rose-600 mt-1">{formatINR(totals.maintenanceTotal)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{machineryCosts.length} maintenance logs</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Wrench className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#00254f] rounded-2xl p-4 text-white shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-300">Total Machinery Cost</p>
            <p className="text-2xl font-extrabold text-[#fe7702] mt-1">{formatINR(totals.grandTotal)}</p>
            <p className="text-[11px] text-slate-300 mt-0.5">Machines + maintenance combined</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/10 text-[#fe7702] flex items-center justify-center">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200/80 w-fit shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('machines')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'machines'
              ? 'bg-[#00254f] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Machines Arrived / Capital ({machines.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('costs')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'costs'
              ? 'bg-[#fe7702] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Maintenance &amp; Cost Register ({machineryCosts.length})
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'machines' ? (
        <DataTable
          data={machineRows}
          columns={machineColumns}
          keyField={(r) => r.machine.id}
          dateAccessor={(r) => r.machine.purchaseDate}
          onRowClick={(r) => {
            setMachineFilter(r.machine.id);
            setActiveTab('costs');
          }}
          searchPlaceholder="Search machine code, name, category, serial..."
          searchFilter={(r, q) =>
            r.machine.machineCode.toLowerCase().includes(q) ||
            r.machine.machineName.toLowerCase().includes(q) ||
            r.machine.category.toLowerCase().includes(q) ||
            (r.machine.manufacturer || '').toLowerCase().includes(q) ||
            (r.machine.serialNumber || '').toLowerCase().includes(q)
          }
        />
      ) : (
        <DataTable
          data={costRows}
          columns={costColumns}
          keyField={(r) => r.c.id}
          dateAccessor={(r) => r.c.date}
          searchPlaceholder="Search machine, work description, vendor, bill..."
          searchFilter={(r, q) =>
            r.machineName.toLowerCase().includes(q) ||
            r.machineCode.toLowerCase().includes(q) ||
            r.c.description.toLowerCase().includes(q) ||
            r.c.category.toLowerCase().includes(q) ||
            (r.c.vendorName || '').toLowerCase().includes(q) ||
            (r.c.billNumber || '').toLowerCase().includes(q)
          }
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={machineFilter}
                onChange={(e) => setMachineFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              >
                <option value="All">All Machines</option>
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.machineCode} — {m.machineName}
                  </option>
                ))}
              </select>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              >
                <option value="All">All Categories</option>
                {costCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          }
        />
      )}

      {/* Wide Non-Scrolling Add/Edit Machine Modal */}
      <Modal
        open={machineModalOpen}
        onClose={() => setMachineModalOpen(false)}
        title={editingMachine ? `Edit Machine (${editingMachine.machineCode})` : 'Add New Machine (Purchase / Arrival)'}
        maxWidth="4xl"
      >
        <form onSubmit={handleMachineSubmit} className="space-y-3">
          {/* Row 1: Machine Name, Category (Add/Delete) & Arrival Date (Optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Machine Name *</label>
              <input
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="e.g. Hydraulic Flyash Brick Press 8-Cavity"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                autoFocus
              />
            </div>

            <div className="relative">
              <div className="flex items-center justify-between mb-1 gap-1">
                <label className="block text-[11px] font-semibold text-slate-600">Category</label>
                <button
                  type="button"
                  onClick={() => setCatPopoverOpen((v) => !v)}
                  className="text-[10px] font-bold text-blue-600 hover:text-blue-700 whitespace-nowrap"
                >
                  {catPopoverOpen ? 'Close' : '+ Add / Delete'}
                </button>
              </div>

              {catPopoverOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setCatPopoverOpen(false)} />
                  <div className="absolute right-0 top-full mt-1.5 z-50 w-72 p-2.5 bg-white border border-blue-200 rounded-xl shadow-xl space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Add New Category
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCategory();
                          }
                        }}
                        placeholder="e.g. Vibrator / Pallet"
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-blue-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleAddCategory}
                        className="px-3 py-1.5 bg-[#00254f] hover:bg-[#001d3f] text-white rounded-lg text-xs font-bold shrink-0"
                      >
                        Add
                      </button>
                    </div>
                    <div className="pt-1.5 border-t border-slate-100">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Saved Categories ({machineCategories.length})
                      </p>
                      <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                        {machineCategories.map((c) => (
                          <div
                            key={c}
                            className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs ${
                              c === mCategory ? 'bg-blue-50 text-blue-800 font-semibold' : 'bg-slate-50 text-slate-700'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setMCategory(c);
                                setCatPopoverOpen(false);
                              }}
                              className="flex-1 text-left truncate"
                            >
                              {c}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(c)}
                              disabled={machineCategories.length <= 1}
                              title={machineCategories.length <= 1 ? 'At least one category required' : `Delete ${c}`}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center gap-1.5">
                <select
                  value={mCategory}
                  onChange={(e) => setMCategory(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  {machineCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                  {mCategory && !machineCategories.includes(mCategory) && (
                    <option value={mCategory}>{mCategory}</option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(mCategory)}
                  disabled={machineCategories.length <= 1 || !machineCategories.includes(mCategory)}
                  title={machineCategories.length <= 1 ? 'At least one category required' : `Delete "${mCategory}"`}
                  className="p-2 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Arrival / Purchase Date (Optional)</label>
              <input
                type="date"
                value={mPurchaseDate}
                onChange={(e) => setMPurchaseDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* Row 2: Machine Purchase Cost & Remarks */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Machine Purchase Cost (INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={mPurchaseCost || ''}
                onChange={(e) => setMPurchaseCost(Number(e.target.value))}
                placeholder="0"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-bold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Remarks</label>
              <input
                value={mRemarks}
                onChange={(e) => setMRemarks(e.target.value)}
                placeholder="Optional notes..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setMachineModalOpen(false)}
              className="px-4 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 rounded-xl font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-1.5 text-xs font-semibold text-white bg-[#00254f] hover:bg-[#001d3f] rounded-xl shadow-xs"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Wide Non-Scrolling Add/Edit Maintenance Cost Modal */}
      <Modal
        open={costModalOpen}
        onClose={() => setCostModalOpen(false)}
        title={editingCost ? 'Edit Machinery Maintenance / Cost' : 'Record Machinery Maintenance / Cost'}
        maxWidth="4xl"
      >
        <form noValidate onSubmit={handleCostSubmit} className="space-y-3">
          {/* Row 1 */}
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date</label>
              <input
                type="date"
                value={cDate}
                onChange={(e) => setCDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-3">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-600">Select Machine</label>
                <button
                  type="button"
                  onClick={() => {
                    setCostModalOpen(false);
                    openNewMachine();
                  }}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  + Add New Machine
                </button>
              </div>
              <select
                value={cMachineId}
                onChange={(e) => setCMachineId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="">
                  {machines.length === 0 ? '-- No Machines (Click + Add New Machine) --' : '-- Select Machine --'}
                </option>
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.machineCode} — {m.machineName} ({m.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 relative">
              <div className="flex items-center justify-between mb-1 gap-1">
                <label className="block text-[11px] font-semibold text-slate-600">Cost Category</label>
                <button
                  type="button"
                  onClick={() => setCostCatPopoverOpen((v) => !v)}
                  className="text-[10px] font-bold text-blue-600 hover:text-blue-700 whitespace-nowrap"
                >
                  {costCatPopoverOpen ? 'Close' : '+ Add / Delete'}
                </button>
              </div>

              {costCatPopoverOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setCostCatPopoverOpen(false)} />
                  <div className="absolute right-0 top-full mt-1.5 z-50 w-72 p-2.5 bg-white border border-blue-200 rounded-xl shadow-xl space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Add New Cost Category
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newCostCatName}
                        onChange={(e) => setNewCostCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCostCategory();
                          }
                        }}
                        placeholder="e.g. Hydraulic / Welding"
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-blue-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleAddCostCategory}
                        className="px-3 py-1.5 bg-[#00254f] hover:bg-[#001d3f] text-white rounded-lg text-xs font-bold shrink-0"
                      >
                        Add
                      </button>
                    </div>
                    <div className="pt-1.5 border-t border-slate-100">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Saved Cost Categories ({costCategories.length})
                      </p>
                      <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                        {costCategories.map((c) => (
                          <div
                            key={c}
                            className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs ${
                              c === cCategory ? 'bg-blue-50 text-blue-800 font-semibold' : 'bg-slate-50 text-slate-700'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setCCategory(c);
                                setCostCatPopoverOpen(false);
                              }}
                              className="flex-1 text-left truncate"
                            >
                              {c}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCostCategory(c)}
                              disabled={costCategories.length <= 1}
                              title={costCategories.length <= 1 ? 'At least one category required' : `Delete ${c}`}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center gap-1.5">
                <select
                  value={cCategory}
                  onChange={(e) => setCCategory(e.target.value as MachineryCostCategory)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  {costCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                  {cCategory && !costCategories.includes(cCategory) && (
                    <option value={cCategory}>{cCategory}</option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => handleDeleteCostCategory(cCategory)}
                  disabled={costCategories.length <= 1 || !costCategories.includes(cCategory)}
                  title={costCategories.length <= 1 ? 'At least one category required' : `Delete "${cCategory}"`}
                  className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Row 2 */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Work / Spare Part Description</label>
            <input
              value={cDescription}
              onChange={(e) => setCDescription(e.target.value)}
              placeholder="e.g. Hydraulic oil seal change & piston servicing"
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
              autoFocus
            />
          </div>

          {/* Row 3 */}
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cost Amount (INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={cAmount || ''}
                onChange={(e) => setCAmount(Number(e.target.value))}
                placeholder="0.00"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-bold text-rose-600"
              />
            </div>
            <div className="sm:col-span-2">
              <PaymentModeSelector
                value={cPaymentMode}
                onChange={(mode) => setCPaymentMode(mode as PaymentMode)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Remarks</label>
              <input
                value={cRemarks}
                onChange={(e) => setCRemarks(e.target.value)}
                placeholder="Additional maintenance notes"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCostModalOpen(false)}
              className="px-4 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 rounded-xl font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-1.5 text-xs font-semibold text-white bg-[#fe7702] hover:bg-[#e56800] rounded-xl shadow-xs"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
