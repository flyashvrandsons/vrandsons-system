import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  HardHat,
  Plus,
  Pencil,
  Trash2,
  Wallet,
  Eye,
  AlertTriangle,
  Copy,
  RefreshCw,
  Check,
  Calendar,
  Factory,
  IndianRupee,
  Printer,
  Download,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Labour, LabourEntryType, LabourTransaction, PaymentMode, StatusType } from '../../types/erp';
import {
  TEAM_LABOUR_ID,
  formatMonthKeyLabel,
  getLabourStats,
  getMonthlyLabourCostSeries,
  MonthlyLabourCostRow,
} from '../../utils/calculations';
import { exportToCSV, formatINR, formatNumber, getTodayISO } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { PaymentModeSelector } from '../../components/ui/PaymentModeSelector';

const LABOUR_ROLES = [
  'Helper',
  'Brick Maker',
  'Loader / Unloader',
  'Machine Operator',
  'Mistri / Mason',
  'Driver',
  'Watchman',
  'Supervisor',
  'Other',
];

const LABOUR_MIGRATION_SQL = `CREATE TABLE IF NOT EXISTS labours (
    id TEXT PRIMARY KEY,
    labour_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    mobile TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'Worker',
    daily_wage NUMERIC NOT NULL DEFAULT 0,
    joining_date DATE,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS labour_transactions (
    id TEXT PRIMARY KEY,
    labour_id TEXT NOT NULL REFERENCES labours(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('DAILY_PAY', 'UDHAR_GIVEN', 'UDHAR_REPAID')),
    amount NUMERIC NOT NULL DEFAULT 0,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_labour_tx_labour_id ON labour_transactions(labour_id);
CREATE INDEX IF NOT EXISTS idx_labour_tx_date ON labour_transactions(date);

ALTER TABLE labours ENABLE ROW LEVEL SECURITY;
ALTER TABLE labour_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access policy" ON labours;
CREATE POLICY "Public full access policy" ON labours FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public full access policy" ON labour_transactions;
CREATE POLICY "Public full access policy" ON labour_transactions FOR ALL USING (true) WITH CHECK (true);

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE labours;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE labour_transactions;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;`;

function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

export const LabourManagementPage: React.FC = () => {
  const {
    state,
    labourSchemaReady,
    refreshFromDatabase,
    addLabour,
    updateLabour,
    deleteLabour,
    addLabourTransaction,
    updateLabourTransaction,
    deleteLabourTransaction,
    requestConfirm,
  } = useERP();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<'monthly' | 'history' | 'workers'>('monthly');
  const [copiedSql, setCopiedSql] = useState(false);

  // Filters for Payment History tab
  const [monthFilter, setMonthFilter] = useState('All');
  const [labourFilter, setLabourFilter] = useState('All');

  // Add/Edit Labour modal state
  const [labourModalOpen, setLabourModalOpen] = useState(false);
  const [editingLabour, setEditingLabour] = useState<Labour | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [role, setRole] = useState('Brick Maker');
  const [dailyWage, setDailyWage] = useState(0);
  const [joiningDate, setJoiningDate] = useState(getTodayISO());
  const [status, setStatus] = useState<StatusType>('Active');
  const [remarks, setRemarks] = useState('');

  // Add/Edit Monthly Labour Payment modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<LabourTransaction | null>(null);
  const [txLabourId, setTxLabourId] = useState(TEAM_LABOUR_ID);
  const [txMonth, setTxMonth] = useState(getCurrentMonthISO()); // YYYY-MM
  const [txType, setTxType] = useState<LabourEntryType>('DAILY_PAY');
  const [txAmount, setTxAmount] = useState(0);
  const [txPaymentMode, setTxPaymentMode] = useState<PaymentMode>('Cash');
  const [txRemarks, setTxRemarks] = useState('');

  // Worker Detail statement modal
  const [khataLabourId, setKhataLabourId] = useState<string | null>(null);

  const labours = state.labours || [];
  const visibleLabours = useMemo(
    () => labours.filter((l) => l.id !== TEAM_LABOUR_ID),
    [labours]
  );
  const labourTransactions = state.labourTransactions || [];
  const todayISO = getTodayISO();

  const monthlySeries = useMemo(() => getMonthlyLabourCostSeries(state), [state]);
  const monthlyDesc = useMemo(() => [...monthlySeries].reverse(), [monthlySeries]);
  const monthStatsByKey = useMemo(() => {
    const map = new Map<string, MonthlyLabourCostRow>();
    for (const row of monthlySeries) map.set(row.monthKey, row);
    return map;
  }, [monthlySeries]);

  const monthlyPaymentsOnly = useMemo(
    () => labourTransactions.filter((t) => t.entryType === 'DAILY_PAY'),
    [labourTransactions]
  );

  const hasLegacyUpaad = useMemo(
    () => labourTransactions.some((t) => t.entryType === 'UDHAR_GIVEN' || t.entryType === 'UDHAR_REPAID'),
    [labourTransactions]
  );

  const availableMonths = useMemo(() => {
    const keys = new Set<string>();
    for (const row of monthlySeries) keys.add(row.monthKey);
    for (const t of labourTransactions) {
      const k = (t.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(k)) keys.add(k);
    }
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [monthlySeries, labourTransactions]);

  const openNewLabour = () => {
    setEditingLabour(null);
    setName('');
    setMobile('');
    setRole('Brick Maker');
    setDailyWage(0);
    setJoiningDate(getTodayISO());
    setStatus('Active');
    setRemarks('');
    setLabourModalOpen(true);
  };

  const openEditLabour = (lb: Labour) => {
    setEditingLabour(lb);
    setName(lb.name);
    setMobile(lb.mobile || '');
    setRole(lb.role || 'Brick Maker');
    setDailyWage(lb.dailyWage || 0);
    setJoiningDate(lb.joiningDate || '');
    setStatus(lb.status);
    setRemarks(lb.remarks || '');
    setLabourModalOpen(true);
  };

  const openNewMonthlyPayment = (presetMonth?: string, presetLabourId?: string) => {
    setEditingTx(null);
    setTxMonth(presetMonth || getCurrentMonthISO());
    setTxLabourId(presetLabourId || TEAM_LABOUR_ID);
    setTxType('DAILY_PAY');
    setTxAmount(0);
    setTxPaymentMode('Cash');
    setTxRemarks('');
    setTxModalOpen(true);
  };

  const openEditTx = (tx: LabourTransaction) => {
    setEditingTx(tx);
    setTxLabourId(tx.labourId || TEAM_LABOUR_ID);
    setTxMonth((tx.date || getTodayISO()).slice(0, 7));
    setTxType(tx.entryType);
    setTxAmount(tx.amount);
    setTxPaymentMode(tx.paymentMode || 'Cash');
    setTxRemarks(tx.remarks || '');
    setTxModalOpen(true);
  };

  useEffect(() => {
    const action = searchParams.get('new');
    if (action === 'labour') {
      openNewLabour();
      setSearchParams({}, { replace: true });
    } else if (action === 'upaad' || action === 'pay' || action === 'udhar' || action === 'monthly') {
      openNewMonthlyPayment();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams]);

  const handleSaveLabour = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      mobile: mobile.trim(),
      role: role.trim() || 'Brick Maker',
      dailyWage: Number(dailyWage) || 0,
      joiningDate: joiningDate || undefined,
      status,
      remarks: remarks.trim() || undefined,
    };
    if (editingLabour) {
      const ok = updateLabour(editingLabour.id, payload);
      if (ok) setLabourModalOpen(false);
    } else {
      const created = addLabour(payload);
      if (created) {
        setLabourModalOpen(false);
        if (txModalOpen) {
          setTxLabourId(created.id);
        }
      }
    }
  };

  const handleSaveTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txLabourId || !txMonth || Number(txAmount) <= 0) return;
    const normalizedDate = `${txMonth}-01`;
    const payload = {
      labourId: txLabourId,
      date: normalizedDate,
      entryType: editingTx ? txType : ('DAILY_PAY' as LabourEntryType),
      amount: Number(txAmount) || 0,
      paymentMode: txPaymentMode,
      remarks: txRemarks.trim() || undefined,
    };
    const ok = editingTx
      ? updateLabourTransaction(editingTx.id, payload)
      : addLabourTransaction(payload);
    if (ok) setTxModalOpen(false);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(LABOUR_MIGRATION_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      // ignore
    }
  };

  // KPI summary across all monthly payouts & production
  const summaryKpis = useMemo(() => {
    const activeCount = visibleLabours.filter((l) => l.status === 'Active').length;
    const totalMonthlyPaid = monthlyPaymentsOnly.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const totalBricksProduced = monthlySeries.reduce((s, m) => s + m.bricksProduced, 0);
    const avgCostPerBrick = totalBricksProduced > 0 ? totalMonthlyPaid / totalBricksProduced : 0;
    const latestMonth = monthlyDesc.find((m) => m.labourPaid > 0 || m.bricksProduced > 0) || null;
    return {
      totalLabours: visibleLabours.length,
      activeCount,
      totalMonthlyPaid,
      totalBricksProduced,
      avgCostPerBrick,
      latestMonth,
    };
  }, [visibleLabours, monthlyPaymentsOnly, monthlySeries, monthlyDesc]);

  // Modal live cost preview for selected month
  const modalPreview = useMemo(() => {
    const monthBricks = (state.productionTransactions || [])
      .filter((p) => (p.date || '').slice(0, 7) === txMonth)
      .reduce((s, p) => s + (Number(p.netGoodBricks) || 0), 0);
    const otherPaidInMonth = monthlyPaymentsOnly
      .filter((t) => (t.date || '').slice(0, 7) === txMonth && t.id !== editingTx?.id)
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const willIncludeInMonthly = !editingTx || txType === 'DAILY_PAY';
    const projectedTotalPaid =
      otherPaidInMonth + (willIncludeInMonthly ? Number(txAmount) || 0 : 0);
    const projectedCostPerBrick = monthBricks > 0 ? projectedTotalPaid / monthBricks : 0;
    return {
      monthBricks,
      otherPaidInMonth,
      projectedTotalPaid,
      projectedCostPerBrick,
    };
  }, [state.productionTransactions, monthlyPaymentsOnly, txMonth, txAmount, editingTx, txType]);

  // Monthly summary table rows (with attached entries for direct Edit action)
  const monthlyTableRows = useMemo(() => {
    return monthlyDesc.map((m) => ({
      ...m,
      entries: monthlyPaymentsOnly.filter((t) => (t.date || '').slice(0, 7) === m.monthKey),
    }));
  }, [monthlyDesc, monthlyPaymentsOnly]);

  type MonthlyTableRow = (typeof monthlyTableRows)[number];
  const monthlyColumns: Column<MonthlyTableRow>[] = [
    {
      key: 'month',
      header: 'Month',
      sortValue: (r) => r.monthKey,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.fullLabel}</p>
          <p className="text-[11px] font-mono text-slate-400">{r.monthKey}</p>
        </div>
      ),
    },
    {
      key: 'bricks',
      header: 'Bricks Manufactured',
      align: 'right',
      sortValue: (r) => r.bricksProduced,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900 tabular-nums">
            {formatNumber(r.bricksProduced)} PCS
          </p>
          <p className="text-[11px] text-slate-400">
            {r.productionBatches} {r.productionBatches === 1 ? 'batch' : 'batches'}
          </p>
        </div>
      ),
    },
    {
      key: 'paid',
      header: 'Labour Paid',
      align: 'right',
      sortValue: (r) => r.labourPaid,
      render: (r) => (
        <div>
          <p className={`font-extrabold tabular-nums ${r.labourPaid > 0 ? 'text-[#00254f]' : 'text-slate-400'}`}>
            {formatINR(r.labourPaid)}
          </p>
          <p className="text-[11px] text-slate-400">
            {r.paymentCount} {r.paymentCount === 1 ? 'entry' : 'entries'}
          </p>
        </div>
      ),
    },
    {
      key: 'costPerBrick',
      header: 'Cost Per Brick',
      align: 'right',
      sortValue: (r) => r.costPerBrick,
      render: (r) =>
        r.bricksProduced > 0 ? (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums border ${
              r.labourPaid > 0
                ? 'bg-orange-50 text-[#c85600] border-orange-200'
                : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}
          >
            ₹{r.costPerBrick.toFixed(2)} / brick
          </span>
        ) : (
          <span className="text-xs text-slate-400">No bricks produced</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end items-center gap-1.5">
          {r.entries.length === 1 ? (
            <button
              type="button"
              onClick={() => openEditTx(r.entries[0])}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
              title="Edit this month's labour payment"
            >
              <Pencil className="w-3 h-3" /> Edit
            </button>
          ) : r.entries.length > 1 ? (
            <button
              type="button"
              onClick={() => {
                setMonthFilter(r.monthKey);
                setActiveTab('history');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
              title="View & edit entries for this month"
            >
              <Pencil className="w-3 h-3" /> Edit ({r.entries.length})
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => openNewMonthlyPayment(r.monthKey)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#00254f] text-white hover:bg-[#001d3f]"
            title="Add labour payment for this month"
          >
            <Plus className="w-3 h-3 text-[#fe7702]" />
            {r.entries.length === 0 ? 'Add Payment' : 'Add'}
          </button>
        </div>
      ),
    },
  ];

  // Filtered payment history
  const filteredTx = useMemo(() => {
    return [...labourTransactions]
      .filter((t) => {
        const mk = (t.date || '').slice(0, 7);
        if (monthFilter !== 'All' && mk !== monthFilter) return false;
        if (labourFilter !== 'All' && t.labourId !== labourFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [labourTransactions, monthFilter, labourFilter]);

  const filteredMonthlyTotal = useMemo(
    () =>
      filteredTx
        .filter((t) => t.entryType === 'DAILY_PAY')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [filteredTx]
  );

  const getWorkerDisplayName = (labourId: string) => {
    if (labourId === TEAM_LABOUR_ID) return 'All Labours (Monthly)';
    return labours.find((l) => l.id === labourId)?.name || 'Unknown Labour';
  };

  const txColumns: Column<LabourTransaction>[] = [
    {
      key: 'month',
      header: 'Month',
      sortValue: (t) => t.date,
      render: (t) => {
        const mk = (t.date || '').slice(0, 7);
        return (
          <div>
            <p className="font-bold text-slate-900">{formatMonthKeyLabel(mk, true)}</p>
            {t.entryType !== 'DAILY_PAY' && (
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Legacy Upaad
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'labour',
      header: 'Paid To',
      sortValue: (t) => getWorkerDisplayName(t.labourId),
      render: (t) => {
        const lb = labours.find((l) => l.id === t.labourId);
        const label = getWorkerDisplayName(t.labourId);
        return (
          <div>
            <button
              type="button"
              onClick={() => setKhataLabourId(t.labourId)}
              className="font-bold text-slate-900 hover:text-[#00254f] hover:underline text-left"
            >
              {label}
            </button>
            <p className="text-[11px] text-slate-500">
              {t.labourId === TEAM_LABOUR_ID ? 'Monthly Team Payout' : lb?.role || ''}
            </p>
          </div>
        );
      },
    },
    {
      key: 'bricks',
      header: 'Bricks in Month',
      align: 'right',
      render: (t) => {
        const ms = monthStatsByKey.get((t.date || '').slice(0, 7));
        if (!ms || ms.bricksProduced <= 0) {
          return <span className="text-xs text-slate-400">0 PCS</span>;
        }
        return (
          <span className="text-xs font-semibold text-slate-700 tabular-nums">
            {formatNumber(ms.bricksProduced)} PCS
          </span>
        );
      },
    },
    {
      key: 'costPerBrick',
      header: 'Month Cost/Brick',
      align: 'right',
      render: (t) => {
        if (t.entryType !== 'DAILY_PAY') return <span className="text-xs text-slate-400">-</span>;
        const ms = monthStatsByKey.get((t.date || '').slice(0, 7));
        if (!ms || ms.bricksProduced <= 0) return <span className="text-xs text-slate-400">-</span>;
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-[#c85600] border border-orange-200 tabular-nums">
            ₹{ms.costPerBrick.toFixed(2)}
          </span>
        );
      },
    },
    {
      key: 'mode',
      header: 'Mode',
      render: (t) => <span className="text-xs font-medium text-slate-600">{t.paymentMode || 'Cash'}</span>,
    },
    {
      key: 'remarks',
      header: 'Remarks',
      render: (t) => <span className="text-xs text-slate-500">{t.remarks || '-'}</span>,
    },
    {
      key: 'amount',
      header: 'Amount Paid',
      align: 'right',
      sortValue: (t) => t.amount,
      render: (t) => (
        <span className="font-extrabold text-[#00254f] tabular-nums">{formatINR(t.amount)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (t) => (
        <div className="flex justify-end gap-1">
          <button
            type="button"
            onClick={() => openEditTx(t)}
            className="p-1.5 rounded-lg hover:bg-blue-50 text-slate-500 hover:text-blue-600"
            title="Edit Payment"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              requestConfirm({
                title: 'Delete Entry',
                message: `Delete this ${formatINR(t.amount)} entry?`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteLabourTransaction(t.id),
              })
            }
            className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600"
            title="Delete Entry"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  // Workers tab rows
  const workerRows = useMemo(
    () =>
      visibleLabours.map((labour) => ({
        labour,
        stats: getLabourStats(state, labour.id, todayISO),
      })),
    [visibleLabours, labourTransactions, todayISO]
  );

  type WorkerRow = (typeof workerRows)[number];
  const workerColumns: Column<WorkerRow>[] = [
    {
      key: 'worker',
      header: 'Labour Details',
      sortValue: (r) => r.labour.name,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">
            {r.labour.name}{' '}
            <span className="text-[11px] font-mono text-slate-400">({r.labour.labourCode})</span>
          </p>
          <p className="text-[11px] text-slate-500">
            {r.labour.role}
            {r.labour.mobile ? ` • ${r.labour.mobile}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'monthlyPaid',
      header: 'Monthly Payments Recorded',
      align: 'right',
      sortValue: (r) => r.stats.totalDailyPaid,
      render: (r) => (
        <div>
          <p className="font-bold text-[#00254f] tabular-nums">
            {formatINR(r.stats.totalDailyPaid)}
          </p>
          <p className="text-[11px] text-slate-400">{r.stats.monthlyTxCount} entries</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.labour.status,
      render: (r) => <StatusBadge status={r.labour.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => openNewMonthlyPayment(getCurrentMonthISO(), r.labour.id)}
            className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
            title="Add Monthly Payment for this worker"
          >
            + Pay
          </button>
          <button
            type="button"
            onClick={() => setKhataLabourId(r.labour.id)}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-[#00254f]"
            title="View Payment History"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openEditLabour(r.labour)}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-blue-600"
            title="Edit Labour"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              requestConfirm({
                title: 'Delete Labour',
                message: `Delete "${r.labour.name}" and all their payment entries permanently?`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteLabour(r.labour.id),
              })
            }
            className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600"
            title="Delete Labour"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const khataLabour = khataLabourId ? labours.find((l) => l.id === khataLabourId) : null;
  const khataEntries = useMemo(() => {
    if (!khataLabourId) return [];
    return labourTransactions
      .filter((t) => t.labourId === khataLabourId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [khataLabourId, labourTransactions]);

  return (
    <div className="space-y-5">
      {/* Database Setup Banner if labour tables are missing */}
      {!labourSchemaReady && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-amber-950">
                  One-Time Database Setup Needed for Labour Management
                </h2>
                <p className="text-xs text-amber-800 mt-0.5">
                  Copy the SQL below and run it once in <strong>Supabase Dashboard → SQL Editor → New Query</strong>, then click Re-check Database.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-bold"
              >
                {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSql ? 'SQL Copied!' : 'Copy SQL'}
              </button>
              <button
                type="button"
                onClick={() => void refreshFromDatabase(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#00254f] hover:bg-[#001d3f] text-white text-xs font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Re-check Database
              </button>
            </div>
          </div>
          <pre className="bg-slate-900 text-slate-100 text-[11px] p-3 rounded-xl overflow-x-auto max-h-40 leading-relaxed">
            {LABOUR_MIGRATION_SQL}
          </pre>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <HardHat className="w-6 h-6 text-[#fe7702]" />
            Labour Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track monthly labour payments, bricks manufactured &amp; per-brick labour cost.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewLabour}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 text-xs font-bold shadow-xs"
          >
            <Plus className="w-4 h-4 text-[#00254f]" /> Add Labour
          </button>
          <button
            type="button"
            onClick={() => openNewMonthlyPayment()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00254f] hover:bg-[#001d3f] text-white text-xs font-bold shadow-md"
          >
            <Wallet className="w-4 h-4 text-[#fe7702]" /> + Add Monthly Payment
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Labours</span>
            <HardHat className="w-4 h-4 text-[#00254f]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{summaryKpis.totalLabours}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">{summaryKpis.activeCount} Active workers</p>
        </div>

        <div className="bg-white rounded-2xl border border-blue-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#00254f] text-xs font-semibold">
            <span>Total Labour Paid (Monthly)</span>
            <IndianRupee className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-[#00254f] mt-1 tabular-nums">
            {formatINR(summaryKpis.totalMonthlyPaid)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {summaryKpis.latestMonth
              ? `${summaryKpis.latestMonth.label}: ${formatINR(summaryKpis.latestMonth.labourPaid)}`
              : 'No monthly payouts logged yet'}
          </p>
        </div>

        <div className="bg-gradient-to-br from-[#00254f] to-[#001a38] rounded-2xl p-4 text-white shadow-sm">
          <div className="flex items-center justify-between text-blue-200 text-xs font-semibold">
            <span>Avg. Labour Cost / Brick</span>
            <Factory className="w-4 h-4 text-[#fe7702]" />
          </div>
          <p className="text-2xl font-extrabold text-[#fe7702] mt-1 tabular-nums">
            ₹{summaryKpis.avgCostPerBrick.toFixed(2)} <span className="text-xs font-semibold text-blue-200">/ brick</span>
          </p>
          <p className="text-[11px] text-blue-200/80 mt-0.5">
            {summaryKpis.latestMonth && summaryKpis.latestMonth.bricksProduced > 0
              ? `${summaryKpis.latestMonth.label}: ₹${summaryKpis.latestMonth.costPerBrick.toFixed(2)} (${formatNumber(summaryKpis.latestMonth.bricksProduced)} bricks)`
              : `Total bricks: ${formatNumber(summaryKpis.totalBricksProduced)} PCS`}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('monthly')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'monthly'
                ? 'bg-[#00254f] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Monthly Cost &amp; Bricks ({monthlyTableRows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'history'
                ? 'bg-[#00254f] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Payment History ({labourTransactions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('workers')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'workers'
                ? 'bg-[#00254f] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Workers ({visibleLabours.length})
          </button>
        </div>

        {activeTab === 'monthly' && (
          <button
            type="button"
            disabled={monthlyTableRows.length === 0}
            onClick={() => {
              const headers = [
                'Month',
                'Month Key',
                'Bricks Manufactured (PCS)',
                'Production Batches',
                'Labour Paid (INR)',
                'Cost Per Brick (INR)',
                'Payment Entries',
              ];
              const csvRows = monthlyTableRows.map((r) => [
                r.fullLabel,
                r.monthKey,
                r.bricksProduced,
                r.productionBatches,
                r.labourPaid,
                r.bricksProduced > 0 ? r.costPerBrick.toFixed(2) : '0.00',
                r.paymentCount,
              ]);
              exportToCSV(`monthly-labour-cost-${getTodayISO()}.csv`, headers, csvRows);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 text-xs font-bold disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" /> Export Monthly CSV
          </button>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'monthly' ? (
        <DataTable<MonthlyTableRow>
          data={monthlyTableRows}
          columns={monthlyColumns}
          keyField={(r) => r.monthKey}
          searchPlaceholder="Search month (e.g. November, 2026-11)..."
          searchFilter={(r, q) =>
            `${r.fullLabel} ${r.label} ${r.monthKey}`.toLowerCase().includes(q.toLowerCase())
          }
          emptyMessage="No monthly production or labour payments recorded yet. Click '+ Add Monthly Payment' to add your first entry."
        />
      ) : activeTab === 'history' ? (
        <div className="space-y-3">
          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-400" />
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-medium"
              >
                <option value="All">All Months</option>
                {availableMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthKeyLabel(mk, true)} ({mk})
                  </option>
                ))}
              </select>

              <select
                value={labourFilter}
                onChange={(e) => setLabourFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-medium"
              >
                <option value="All">All Labours &amp; Team</option>
                <option value={TEAM_LABOUR_ID}>All Labours (Monthly)</option>
                {visibleLabours.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.labourCode})
                  </option>
                ))}
              </select>

              {(monthFilter !== 'All' || labourFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setMonthFilter('All');
                    setLabourFilter('All');
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl"
                >
                  Reset Filters
                </button>
              )}
            </div>

            <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-1.5 flex items-center gap-3 text-xs">
              <span className="font-semibold text-blue-900">Filtered Monthly Paid:</span>
              <span className="font-extrabold text-[#00254f] tabular-nums">
                {formatINR(filteredMonthlyTotal)}
              </span>
            </div>
          </div>

          {hasLegacyUpaad && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2 text-xs text-amber-900">
              Note: Purani <strong>Legacy Upaad</strong> entries ko cost per brick calculation me count nahi kiya gaya hai. Agar convert karna ho to us entry par <strong>Edit (Pencil)</strong> click karein.
            </div>
          )}

          <DataTable<LabourTransaction>
            data={filteredTx}
            columns={txColumns}
            keyField={(t) => t.id}
            searchPlaceholder="Search month, labour, payment mode, remarks..."
            searchFilter={(t, q) => {
              const mk = (t.date || '').slice(0, 7);
              const label = getWorkerDisplayName(t.labourId);
              return `${formatMonthKeyLabel(mk, true)} ${mk} ${label} ${t.paymentMode} ${t.remarks || ''}`
                .toLowerCase()
                .includes(q.toLowerCase());
            }}
            emptyMessage="No monthly labour payment entries found. Click '+ Add Monthly Payment' to record one."
          />
        </div>
      ) : (
        <DataTable<WorkerRow>
          data={workerRows}
          columns={workerColumns}
          keyField={(r) => r.labour.id}
          searchPlaceholder="Search labour name, role, mobile..."
          searchFilter={(r, q) =>
            `${r.labour.name} ${r.labour.labourCode} ${r.labour.role} ${r.labour.mobile || ''}`
              .toLowerCase()
              .includes(q.toLowerCase())
          }
          emptyMessage="No labours added yet. Click '+ Add Labour' to add workers."
        />
      )}

      {/* ADD / EDIT LABOUR MODAL */}
      <Modal
        open={labourModalOpen}
        onClose={() => setLabourModalOpen(false)}
        title={editingLabour ? `Edit Labour — ${editingLabour.labourCode}` : 'Add New Labour'}
        subtitle="Add worker details."
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveLabour} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Worker Name *</label>
              <input
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rameshbhai Solanki"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Number</label>
              <input
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Work Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                {LABOUR_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Base Rate (₹)</label>
              <input
                type="number"
                min={0}
                step="1"
                value={dailyWage || ''}
                onChange={(e) => setDailyWage(Number(e.target.value))}
                placeholder="Optional"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusType)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Joining Date</label>
              <input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
              <input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional note / address"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setLabourModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold text-white bg-[#00254f] hover:bg-[#001d3f] rounded-xl"
            >
              {editingLabour ? 'Update Labour' : 'Save Labour'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT MONTHLY LABOUR PAYMENT MODAL */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={editingTx ? 'Edit Monthly Labour Payment' : 'Add Monthly Labour Payment'}
        subtitle="Enter total rupees given to labour for a month to auto-calculate cost per brick."
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Select Month *</label>
              <input
                type="month"
                required
                value={txMonth}
                onChange={(e) => setTxMonth(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl font-semibold"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Paid To *</label>
                <button
                  type="button"
                  onClick={openNewLabour}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  + Add New Labour
                </button>
              </div>
              <select
                required
                value={txLabourId}
                onChange={(e) => setTxLabourId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl font-medium"
              >
                <option value={TEAM_LABOUR_ID}>All Labours (Monthly Total)</option>
                {visibleLabours.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.labourCode}) — {l.role}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {editingTx && editingTx.entryType !== 'DAILY_PAY' && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-900">
                This is a legacy Upaad entry. Switch to Monthly Payment to include it in Cost/Brick:
              </span>
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as LabourEntryType)}
                className="px-2.5 py-1 text-xs font-bold bg-white border border-amber-300 rounded-lg"
              >
                <option value="DAILY_PAY">Monthly Payment (Include in Cost/Brick)</option>
                <option value={editingTx.entryType}>Keep as Legacy Upaad</option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Amount Paid in Month (₹) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="any"
                autoFocus
                value={txAmount || ''}
                onChange={(e) => setTxAmount(Number(e.target.value))}
                placeholder="e.g. 100000"
                className="w-full px-3 py-2 text-sm font-bold border border-slate-200 rounded-xl"
              />
            </div>

            <PaymentModeSelector
              label="Payment Mode"
              value={txPaymentMode}
              onChange={(m) => setTxPaymentMode(m)}
            />

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
              <input
                value={txRemarks}
                onChange={(e) => setTxRemarks(e.target.value)}
                placeholder="e.g. November full payout"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* Live Per-Brick Cost Preview */}
          <div className="rounded-2xl bg-[#00254f] text-white p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-blue-200">
                Bricks Made ({formatMonthKeyLabel(txMonth, false)})
              </p>
              <p className="text-base font-extrabold text-white mt-0.5 tabular-nums">
                {formatNumber(modalPreview.monthBricks)} PCS
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-blue-200">
                Total Labour Paid ({formatMonthKeyLabel(txMonth, false)})
              </p>
              <p className="text-base font-extrabold text-emerald-300 mt-0.5 tabular-nums">
                {formatINR(modalPreview.projectedTotalPaid)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-blue-200">
                Per Brick Cost
              </p>
              <p className="text-base font-extrabold text-[#fe7702] mt-0.5 tabular-nums">
                {modalPreview.monthBricks > 0
                  ? `₹${modalPreview.projectedCostPerBrick.toFixed(2)} / brick`
                  : 'No bricks logged'}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!txLabourId || !txMonth || Number(txAmount) <= 0}
              className="px-5 py-2 text-xs font-bold text-white bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-50 rounded-xl"
            >
              {editingTx ? 'Update Payment' : 'Save Monthly Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* WORKER / TEAM PAYMENT HISTORY MODAL */}
      <Modal
        open={Boolean(khataLabourId)}
        onClose={() => setKhataLabourId(null)}
        title={
          khataLabourId === TEAM_LABOUR_ID
            ? 'All Labours (Monthly) — Payment History'
            : khataLabour
            ? `${khataLabour.name} (${khataLabour.labourCode}) — Payment History`
            : 'Payment History'
        }
        subtitle={
          khataLabourId === TEAM_LABOUR_ID
            ? 'Combined monthly labour payments'
            : khataLabour
            ? `${khataLabour.role}${khataLabour.mobile ? ` • ${khataLabour.mobile}` : ''}`
            : ''
        }
        maxWidth="4xl"
      >
        {khataLabourId && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 no-print">
              <button
                type="button"
                onClick={() => openNewMonthlyPayment(getCurrentMonthISO(), khataLabourId)}
                className="px-3 py-1.5 rounded-xl bg-[#00254f] text-white text-xs font-bold"
              >
                + Add Monthly Payment
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={khataEntries.length === 0}
                  onClick={() => {
                    const headers = ['Month', 'Type', 'Payment Mode', 'Remarks', 'Amount (INR)'];
                    const csvRows = khataEntries.map((tx) => [
                      formatMonthKeyLabel((tx.date || '').slice(0, 7), true),
                      tx.entryType === 'DAILY_PAY' ? 'Monthly Payment' : 'Legacy Upaad',
                      tx.paymentMode,
                      tx.remarks || '',
                      tx.amount,
                    ]);
                    exportToCSV(
                      `labour-payments-${khataLabour?.labourCode || 'team'}-${getTodayISO()}.csv`,
                      headers,
                      csvRows
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 text-xs font-bold disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5 text-left">Month</th>
                      <th className="px-3 py-2.5 text-left">Type</th>
                      <th className="px-3 py-2.5 text-left">Mode</th>
                      <th className="px-3 py-2.5 text-left">Remarks</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                      <th className="px-3 py-2.5 text-right no-print">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {khataEntries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No entries recorded yet.
                        </td>
                      </tr>
                    ) : (
                      khataEntries.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-semibold text-slate-700">
                            {formatMonthKeyLabel((tx.date || '').slice(0, 7), true)}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                tx.entryType === 'DAILY_PAY'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {tx.entryType === 'DAILY_PAY' ? 'Monthly Payment' : 'Legacy Upaad'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-600">{tx.paymentMode}</td>
                          <td className="px-3 py-2 text-slate-500">{tx.remarks || '-'}</td>
                          <td className="px-3 py-2 text-right font-extrabold text-[#00254f] tabular-nums">
                            {formatINR(tx.amount)}
                          </td>
                          <td className="px-3 py-2 text-right no-print">
                            <button
                              type="button"
                              onClick={() => openEditTx(tx)}
                              className="p-1 rounded-lg hover:bg-blue-50 text-slate-500 hover:text-blue-600"
                              title="Edit Entry"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
