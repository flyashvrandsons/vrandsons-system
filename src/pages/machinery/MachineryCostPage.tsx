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

const MACHINE_CATEGORIES = [
  'Brick Press',
  'Pan Mixer',
  'Conveyor Belt',
  'Loader / JCB',
  'Generator / DG',
  'Curing / Boiler',
  'Electrical Panel',
  'Other',
];

const COST_CATEGORIES: MachineryCostCategory[] = [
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
END $$;`;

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
  const [mManufacturer, setMManufacturer] = useState('');
  const [mSerial, setMSerial] = useState('');
  const [mPurchaseDate, setMPurchaseDate] = useState(getTodayISO());
  const [mPurchaseCost, setMPurchaseCost] = useState<number>(0);
  const [mInstallCost, setMInstallCost] = useState<number>(0);
  const [mStatus, setMStatus] = useState<Machine['status']>('Active');
  const [mRemarks, setMRemarks] = useState('');

  // Maintenance / Cost Modal State
  const [costModalOpen, setCostModalOpen] = useState(false);
  const [editingCost, setEditingCost] = useState<MachineryCost | null>(null);
  const [cDate, setCDate] = useState(getTodayISO());
  const [cMachineId, setCMachineId] = useState('');
  const [cCategory, setCCategory] = useState<MachineryCostCategory>('Maintenance');
  const [cDescription, setCDescription] = useState('');
  const [cVendor, setCVendor] = useState('');
  const [cBillNo, setCBillNo] = useState('');
  const [cAmount, setCAmount] = useState<number>(0);
  const [cPaymentMode, setCPaymentMode] = useState<PaymentMode>('Cash');
  const [cRemarks, setCRemarks] = useState('');

  const machines = state.machines || [];
  const machineryCosts = state.machineryCosts || [];

  const openNewMachine = () => {
    setEditingMachine(null);
    setMName('');
    setMCategory('Brick Press');
    setMManufacturer('');
    setMSerial('');
    setMPurchaseDate(getTodayISO());
    setMPurchaseCost(0);
    setMInstallCost(0);
    setMStatus('Active');
    setMRemarks('');
    setMachineModalOpen(true);
  };

  const openEditMachine = (m: Machine) => {
    setEditingMachine(m);
    setMName(m.machineName);
    setMCategory(m.category || 'Brick Press');
    setMManufacturer(m.manufacturer || '');
    setMSerial(m.serialNumber || '');
    setMPurchaseDate(m.purchaseDate || getTodayISO());
    setMPurchaseCost(m.purchaseCost || 0);
    setMInstallCost(m.installationCost || 0);
    setMStatus(m.status);
    setMRemarks(m.remarks || '');
    setMachineModalOpen(true);
  };

  const openNewCost = (preselectedMachineId?: string) => {
    setEditingCost(null);
    setCDate(getTodayISO());
    setCMachineId(preselectedMachineId || machines[0]?.id || '');
    setCCategory('Maintenance');
    setCDescription('');
    setCVendor('');
    setCBillNo('');
    setCAmount(0);
    setCPaymentMode('Cash');
    setCRemarks('');
    setCostModalOpen(true);
  };

  const openEditCost = (c: MachineryCost) => {
    setEditingCost(c);
    setCDate(c.date);
    setCMachineId(c.machineId);
    setCCategory(c.category);
    setCDescription(c.description);
    setCVendor(c.vendorName || '');
    setCBillNo(c.billNumber || '');
    setCAmount(c.amount);
    setCPaymentMode(c.paymentMode || 'Cash');
    setCRemarks(c.remarks || '');
    setCostModalOpen(true);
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
      manufacturer: mManufacturer.trim() || undefined,
      serialNumber: mSerial.trim() || undefined,
      purchaseDate: mPurchaseDate,
      purchaseCost: Number(mPurchaseCost) || 0,
      installationCost: Number(mInstallCost) || 0,
      status: mStatus,
      remarks: mRemarks.trim() || undefined,
    };
    const ok = editingMachine
      ? updateMachine(editingMachine.id, payload)
      : Boolean(addMachine(payload));
    if (ok) setMachineModalOpen(false);
  };

  const handleCostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cMachineId || !cDescription.trim() || cAmount <= 0) return;
    const payload = {
      machineId: cMachineId,
      date: cDate,
      category: cCategory,
      description: cDescription.trim(),
      vendorName: cVendor.trim() || undefined,
      billNumber: cBillNo.trim() || undefined,
      amount: Number(cAmount),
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
      .sort((a, b) => b.machine.purchaseDate.localeCompare(a.machine.purchaseDate));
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
          {formatDate(r.machine.purchaseDate)}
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

  const liveCapitalPreview = (Number(mPurchaseCost) || 0) + (Number(mInstallCost) || 0);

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
                {COST_CATEGORIES.map((cat) => (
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
          {/* Row 1 */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Machine Name *</label>
              <input
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="e.g. Hydraulic Flyash Brick Press 8-Cavity"
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
              <select
                value={mCategory}
                onChange={(e) => setMCategory(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
              >
                {MACHINE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Manufacturer / Brand</label>
              <input
                value={mManufacturer}
                onChange={(e) => setMManufacturer(e.target.value)}
                placeholder="Supplier / Brand"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Serial / Model No.</label>
              <input
                value={mSerial}
                onChange={(e) => setMSerial(e.target.value)}
                placeholder="Model / Serial"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Arrival / Purchase Date *</label>
              <input
                type="date"
                required
                value={mPurchaseDate}
                onChange={(e) => setMPurchaseDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Machine Purchase Cost (INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={mPurchaseCost || ''}
                onChange={(e) => setMPurchaseCost(Number(e.target.value))}
                placeholder="0"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-bold"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Installation / Transport Cost (INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={mInstallCost || ''}
                onChange={(e) => setMInstallCost(Number(e.target.value))}
                placeholder="0"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
              <select
                value={mStatus}
                onChange={(e) => setMStatus(e.target.value as Machine['status'])}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
              >
                <option value="Active">Active</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-[#00254f] text-white">
              <p className="text-[10px] uppercase tracking-wider text-slate-300">Initial Total</p>
              <p className="text-sm font-extrabold text-[#fe7702] tabular-nums">{formatINR(liveCapitalPreview)}</p>
            </div>
          </div>

          {/* Row 3 */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Remarks / Machine Specifications</label>
            <input
              value={mRemarks}
              onChange={(e) => setMRemarks(e.target.value)}
              placeholder="Capacity, warranty info, motor HP, notes..."
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
            />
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
              {editingMachine ? 'Update Machine in DB' : 'Save Machine to DB'}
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
        <form onSubmit={handleCostSubmit} className="space-y-3">
          {/* Row 1 */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date *</label>
              <input
                type="date"
                required
                value={cDate}
                onChange={(e) => setCDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="col-span-3">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-600">Select Machine *</label>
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
                required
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
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cost Category *</label>
              <select
                value={cCategory}
                onChange={(e) => setCCategory(e.target.value as MachineryCostCategory)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
              >
                {COST_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div className="col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Work / Spare Part Description *</label>
              <input
                required
                value={cDescription}
                onChange={(e) => setCDescription(e.target.value)}
                placeholder="e.g. Hydraulic oil seal change & piston servicing"
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
                autoFocus
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Technician / Vendor Name</label>
              <input
                value={cVendor}
                onChange={(e) => setCVendor(e.target.value)}
                placeholder="Service engineer / Hardware shop"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Bill / Slip No.</label>
              <input
                value={cBillNo}
                onChange={(e) => setCBillNo(e.target.value)}
                placeholder="Optional bill no."
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* Row 3 */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cost Amount (INR) *</label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={cAmount || ''}
                onChange={(e) => setCAmount(Number(e.target.value))}
                placeholder="0.00"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-bold text-rose-600"
              />
            </div>
            <div className="col-span-2">
              <PaymentModeSelector
                value={cPaymentMode}
                onChange={(mode) => setCPaymentMode(mode as PaymentMode)}
              />
            </div>
            <div className="col-span-2">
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
              {editingCost ? 'Update Cost in DB' : 'Save Cost to DB'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
