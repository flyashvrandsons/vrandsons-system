import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  HardHat,
  Plus,
  Pencil,
  Trash2,
  IndianRupee,
  Wallet,
  Eye,
  AlertTriangle,
  Copy,
  RefreshCw,
  Check,
  Calendar,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Printer,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Labour, LabourEntryType, LabourTransaction, PaymentMode, StatusType } from '../../types/erp';
import { getLabourStats } from '../../utils/calculations';
import { formatDate, formatINR, getTodayISO } from '../../utils/format';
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

type DatePreset = 'all' | 'today' | 'yesterday' | 'month' | 'custom';

function getYesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

function getMonthStartISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function getEntryTypeMeta(type: LabourEntryType) {
  if (type === 'UDHAR_GIVEN') {
    return {
      label: 'Udhar Taken',
      subLabel: 'Loan / Advance Given',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (type === 'UDHAR_REPAID') {
    return {
      label: 'Udhar Repaid',
      subLabel: 'Returned / Deducted',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  return {
    label: 'Daily Payment',
    subLabel: 'Everyday Wage Paid',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  };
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

  const [activeTab, setActiveTab] = useState<'workers' | 'register'>('workers');
  const [copiedSql, setCopiedSql] = useState(false);

  // Filters for register tab
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState(getMonthStartISO());
  const [customTo, setCustomTo] = useState(getTodayISO());
  const [labourFilter, setLabourFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState<'All' | LabourEntryType>('All');

  // Add/Edit Labour modal state
  const [labourModalOpen, setLabourModalOpen] = useState(false);
  const [editingLabour, setEditingLabour] = useState<Labour | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [role, setRole] = useState('Helper');
  const [dailyWage, setDailyWage] = useState(0);
  const [joiningDate, setJoiningDate] = useState(getTodayISO());
  const [status, setStatus] = useState<StatusType>('Active');
  const [remarks, setRemarks] = useState('');

  // Add/Edit Payment or Udhar modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<LabourTransaction | null>(null);
  const [txLabourId, setTxLabourId] = useState('');
  const [txDate, setTxDate] = useState(getTodayISO());
  const [txType, setTxType] = useState<LabourEntryType>('DAILY_PAY');
  const [txAmount, setTxAmount] = useState(0);
  const [txPaymentMode, setTxPaymentMode] = useState<PaymentMode>('Cash');
  const [txRemarks, setTxRemarks] = useState('');

  // Worker Khata / Detail statement modal
  const [khataLabourId, setKhataLabourId] = useState<string | null>(null);

  const labours = state.labours || [];
  const labourTransactions = state.labourTransactions || [];
  const todayISO = getTodayISO();

  const openNewLabour = () => {
    setEditingLabour(null);
    setName('');
    setMobile('');
    setRole('Helper');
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
    setRole(lb.role || 'Helper');
    setDailyWage(lb.dailyWage || 0);
    setJoiningDate(lb.joiningDate || '');
    setStatus(lb.status);
    setRemarks(lb.remarks || '');
    setLabourModalOpen(true);
  };

  const openNewTx = (presetLabourId?: string, presetType: LabourEntryType = 'DAILY_PAY') => {
    const targetId = presetLabourId || labours.find((l) => l.status === 'Active')?.id || labours[0]?.id || '';
    const targetLabour = labours.find((l) => l.id === targetId);
    const targetStats = targetId ? getLabourStats(state, targetId, todayISO) : null;

    setEditingTx(null);
    setTxLabourId(targetId);
    setTxDate(getTodayISO());
    setTxType(presetType);
    if (presetType === 'DAILY_PAY' && targetLabour && targetLabour.dailyWage > 0) {
      setTxAmount(targetLabour.dailyWage);
    } else if (presetType === 'UDHAR_REPAID' && targetStats && targetStats.udharBalance > 0) {
      setTxAmount(targetStats.udharBalance);
    } else {
      setTxAmount(0);
    }
    setTxPaymentMode('Cash');
    setTxRemarks('');
    setTxModalOpen(true);
  };

  const openEditTx = (tx: LabourTransaction) => {
    setEditingTx(tx);
    setTxLabourId(tx.labourId);
    setTxDate(tx.date);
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
    } else if (action === 'pay' || action === 'daily') {
      openNewTx(undefined, 'DAILY_PAY');
      setSearchParams({}, { replace: true });
    } else if (action === 'udhar') {
      openNewTx(undefined, 'UDHAR_GIVEN');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams]);

  const handleSaveLabour = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      mobile: mobile.trim(),
      role: role.trim() || 'Helper',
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
    if (!txLabourId || Number(txAmount) <= 0) return;
    const payload = {
      labourId: txLabourId,
      date: txDate || getTodayISO(),
      entryType: txType,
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

  // Worker summary rows
  const workerRows = useMemo(
    () =>
      labours.map((labour) => ({
        labour,
        stats: getLabourStats(state, labour.id, todayISO),
      })),
    [labours, labourTransactions, todayISO]
  );

  // Filtered transactions for Register
  const filteredTx = useMemo(() => {
    const yesterdayISO = getYesterdayISO();
    const monthStart = getMonthStartISO();

    return labourTransactions.filter((t) => {
      if (labourFilter !== 'All' && t.labourId !== labourFilter) return false;
      if (typeFilter !== 'All' && t.entryType !== typeFilter) return false;
      if (datePreset === 'today' && t.date !== todayISO) return false;
      if (datePreset === 'yesterday' && t.date !== yesterdayISO) return false;
      if (datePreset === 'month' && t.date < monthStart) return false;
      if (datePreset === 'custom') {
        if (customFrom && t.date < customFrom) return false;
        if (customTo && t.date > customTo) return false;
      }
      return true;
    });
  }, [labourTransactions, labourFilter, typeFilter, datePreset, customFrom, customTo, todayISO]);

  // Overall KPIs
  const summaryKpis = useMemo(() => {
    const activeCount = labours.filter((l) => l.status === 'Active').length;
    const todayDailyPaid = labourTransactions
      .filter((t) => t.entryType === 'DAILY_PAY' && t.date === todayISO)
      .reduce((s, t) => s + t.amount, 0);
    const totalDailyPaid = labourTransactions
      .filter((t) => t.entryType === 'DAILY_PAY')
      .reduce((s, t) => s + t.amount, 0);
    const totalUdharTaken = labourTransactions
      .filter((t) => t.entryType === 'UDHAR_GIVEN')
      .reduce((s, t) => s + t.amount, 0);
    const totalUdharRepaid = labourTransactions
      .filter((t) => t.entryType === 'UDHAR_REPAID')
      .reduce((s, t) => s + t.amount, 0);
    const totalUdharBaki = totalUdharTaken - totalUdharRepaid;

    return {
      totalLabours: labours.length,
      activeCount,
      todayDailyPaid,
      totalDailyPaid,
      totalUdharTaken,
      totalUdharRepaid,
      totalUdharBaki,
    };
  }, [labours, labourTransactions, todayISO]);

  const registerStats = useMemo(() => {
    const daily = filteredTx.filter((t) => t.entryType === 'DAILY_PAY').reduce((s, t) => s + t.amount, 0);
    const udharGiven = filteredTx.filter((t) => t.entryType === 'UDHAR_GIVEN').reduce((s, t) => s + t.amount, 0);
    const udharRepaid = filteredTx.filter((t) => t.entryType === 'UDHAR_REPAID').reduce((s, t) => s + t.amount, 0);
    return { daily, udharGiven, udharRepaid };
  }, [filteredTx]);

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
            {r.labour.dailyWage > 0 ? ` • Wage: ${formatINR(r.labour.dailyWage)}/day` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'today',
      header: 'Today Paid',
      align: 'right',
      sortValue: (r) => r.stats.todayDailyPaid,
      render: (r) => (
        <span className="font-semibold text-blue-700 tabular-nums">
          {formatINR(r.stats.todayDailyPaid)}
        </span>
      ),
    },
    {
      key: 'dailyTotal',
      header: 'Total Daily Paid',
      align: 'right',
      sortValue: (r) => r.stats.totalDailyPaid,
      render: (r) => (
        <span className="font-bold text-slate-800 tabular-nums">
          {formatINR(r.stats.totalDailyPaid)}
        </span>
      ),
    },
    {
      key: 'udharTaken',
      header: 'Udhar Liya',
      align: 'right',
      sortValue: (r) => r.stats.totalUdharTaken,
      render: (r) => (
        <span className="font-semibold text-rose-700 tabular-nums">
          {formatINR(r.stats.totalUdharTaken)}
        </span>
      ),
    },
    {
      key: 'udharRepaid',
      header: 'De Diye',
      align: 'right',
      sortValue: (r) => r.stats.totalUdharRepaid,
      render: (r) => (
        <span className="font-semibold text-emerald-700 tabular-nums">
          {formatINR(r.stats.totalUdharRepaid)}
        </span>
      ),
    },
    {
      key: 'udharBaki',
      header: 'Udhar Baki',
      align: 'right',
      sortValue: (r) => r.stats.udharBalance,
      render: (r) => (
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums border ${
            r.stats.udharBalance > 0
              ? 'bg-amber-50 text-amber-800 border-amber-300'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {formatINR(r.stats.udharBalance)}
        </span>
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
      header: 'Quick Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => openNewTx(r.labour.id, 'DAILY_PAY')}
            className="px-2 py-1 text-[11px] font-bold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
            title="Give Daily Payment"
          >
            + Daily
          </button>
          <button
            type="button"
            onClick={() => openNewTx(r.labour.id, 'UDHAR_GIVEN')}
            className="px-2 py-1 text-[11px] font-bold rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
            title="Give Udhar / Advance"
          >
            + Udhar
          </button>
          {r.stats.udharBalance > 0 && (
            <button
              type="button"
              onClick={() => openNewTx(r.labour.id, 'UDHAR_REPAID')}
              className="px-2 py-1 text-[11px] font-bold rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
              title="Receive Udhar Repayment"
            >
              + Repay
            </button>
          )}
          <button
            type="button"
            onClick={() => setKhataLabourId(r.labour.id)}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-[#00254f]"
            title="View Worker Khata"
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
                message: `Delete "${r.labour.name}" and all their payment/udhar records permanently?`,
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

  const txColumns: Column<LabourTransaction>[] = [
    {
      key: 'date',
      header: 'Date',
      sortValue: (t) => t.date,
      render: (t) => <span className="font-semibold text-slate-700">{formatDate(t.date)}</span>,
    },
    {
      key: 'labour',
      header: 'Labour',
      sortValue: (t) => labours.find((l) => l.id === t.labourId)?.name || '',
      render: (t) => {
        const lb = labours.find((l) => l.id === t.labourId);
        return (
          <div>
            <button
              type="button"
              onClick={() => lb && setKhataLabourId(lb.id)}
              className="font-bold text-slate-900 hover:text-[#00254f] hover:underline text-left"
            >
              {lb?.name || 'Unknown Labour'}
            </button>
            <p className="text-[11px] text-slate-500">{lb?.role || ''}</p>
          </div>
        );
      },
    },
    {
      key: 'type',
      header: 'Entry Type',
      sortValue: (t) => t.entryType,
      render: (t) => {
        const meta = getEntryTypeMeta(t.entryType);
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}>
            {meta.label}
          </span>
        );
      },
    },
    {
      key: 'mode',
      header: 'Payment Mode',
      render: (t) => <span className="text-xs font-medium text-slate-600">{t.paymentMode || 'Cash'}</span>,
    },
    {
      key: 'remarks',
      header: 'Remarks',
      render: (t) => <span className="text-xs text-slate-500">{t.remarks || '-'}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortValue: (t) => t.amount,
      render: (t) => (
        <span
          className={`font-extrabold tabular-nums ${
            t.entryType === 'UDHAR_GIVEN'
              ? 'text-rose-700'
              : t.entryType === 'UDHAR_REPAID'
              ? 'text-emerald-700'
              : 'text-[#00254f]'
          }`}
        >
          {formatINR(t.amount)}
        </span>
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
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-blue-600"
            title="Edit Entry"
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

  const selectedTxWorker = labours.find((l) => l.id === txLabourId);
  const selectedTxStats = txLabourId ? getLabourStats(state, txLabourId, todayISO) : null;

  const khataLabour = khataLabourId ? labours.find((l) => l.id === khataLabourId) : null;
  const khataStats = khataLabour ? getLabourStats(state, khataLabour.id, todayISO) : null;
  const khataEntries = useMemo(() => {
    if (!khataLabour) return [];
    const asc = labourTransactions
      .filter((t) => t.labourId === khataLabour.id)
      .sort((a, b) => a.date.localeCompare(b.date));
    let runningUdhar = 0;
    return asc
      .map((t) => {
        if (t.entryType === 'UDHAR_GIVEN') runningUdhar += t.amount;
        if (t.entryType === 'UDHAR_REPAID') runningUdhar -= t.amount;
        return { tx: t, runningUdhar };
      })
      .reverse();
  }, [khataLabour, labourTransactions]);

  return (
    <div className="space-y-5">
      {/* Database Setup Banner when labour tables haven't been created in Supabase yet */}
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
            Track workers, everyday wage payments, Udhar (loan/advance) taken, repayments &amp; pending balance.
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
            onClick={() => openNewTx(undefined, 'UDHAR_GIVEN')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-bold shadow-xs"
          >
            <Wallet className="w-4 h-4 text-[#fe7702]" /> Udhar / Repay
          </button>
          <button
            type="button"
            onClick={() => openNewTx(undefined, 'DAILY_PAY')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00254f] hover:bg-[#001d3f] text-white text-xs font-bold shadow-md"
          >
            <Plus className="w-4 h-4 text-[#fe7702]" /> + Daily Payment
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Labours</span>
            <HardHat className="w-4 h-4 text-[#00254f]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{summaryKpis.totalLabours}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">{summaryKpis.activeCount} Active workers</p>
        </div>

        <div className="bg-white rounded-2xl border border-blue-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-blue-700 text-xs font-semibold">
            <span>Today Daily Paid</span>
            <Banknote className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-blue-800 mt-1 tabular-nums">
            {formatINR(summaryKpis.todayDailyPaid)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">{formatDate(todayISO)}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
            <span>Total Daily Paid</span>
            <IndianRupee className="w-4 h-4 text-[#00254f]" />
          </div>
          <p className="text-2xl font-extrabold text-[#00254f] mt-1 tabular-nums">
            {formatINR(summaryKpis.totalDailyPaid)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">All-time everyday wages</p>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-rose-700 text-xs font-semibold">
            <span>Udhar Liya / De Diye</span>
            <ArrowUpRight className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-lg font-extrabold text-rose-700 mt-1 tabular-nums">
            {formatINR(summaryKpis.totalUdharTaken)}
          </p>
          <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">
            Returned: {formatINR(summaryKpis.totalUdharRepaid)}
          </p>
        </div>

        <div className="bg-gradient-to-br from-[#00254f] to-[#001a38] rounded-2xl p-4 text-white shadow-sm col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-blue-200 text-xs font-semibold">
            <span>Total Udhar Baki</span>
            <ArrowDownLeft className="w-4 h-4 text-[#fe7702]" />
          </div>
          <p className="text-2xl font-extrabold text-[#fe7702] mt-1 tabular-nums">
            {formatINR(summaryKpis.totalUdharBaki)}
          </p>
          <p className="text-[11px] text-blue-200/80 mt-0.5">Remaining pending balance</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('workers')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'workers'
              ? 'bg-[#00254f] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Workers &amp; Udhar Summary ({labours.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('register')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'register'
              ? 'bg-[#00254f] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Everyday Payment &amp; Udhar Register ({labourTransactions.length})
        </button>
      </div>

      {activeTab === 'workers' ? (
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
          emptyMessage="No labours added yet. Click '+ Add Labour' to add your workers and track daily wages & udhar."
        />
      ) : (
        <div className="space-y-3">
          {/* Date & Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Calendar className="w-4 h-4 text-slate-400 mr-1" />
              {(
                [
                  { id: 'all', label: 'All Dates' },
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: 'month', label: 'This Month' },
                  { id: 'custom', label: 'Custom' },
                ] as { id: DatePreset; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDatePreset(p.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    datePreset === p.id
                      ? 'bg-[#00254f] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              {datePreset === 'custom' && (
                <div className="flex items-center gap-1.5 ml-2">
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="px-2 py-1 text-xs border border-slate-200 rounded-lg"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="px-2 py-1 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={labourFilter}
                onChange={(e) => setLabourFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-medium"
              >
                <option value="All">All Labours</option>
                {labours.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.labourCode})
                  </option>
                ))}
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'All' | LabourEntryType)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-medium"
              >
                <option value="All">All Types</option>
                <option value="DAILY_PAY">Daily Payment</option>
                <option value="UDHAR_GIVEN">Udhar Taken</option>
                <option value="UDHAR_REPAID">Udhar Repaid</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2 flex items-center justify-between">
              <span className="font-semibold text-blue-800">Filtered Daily Paid</span>
              <span className="font-extrabold text-blue-900">{formatINR(registerStats.daily)}</span>
            </div>
            <div className="bg-rose-50/70 border border-rose-200 rounded-xl px-3.5 py-2 flex items-center justify-between">
              <span className="font-semibold text-rose-800">Filtered Udhar Given</span>
              <span className="font-extrabold text-rose-900">{formatINR(registerStats.udharGiven)}</span>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-3.5 py-2 flex items-center justify-between">
              <span className="font-semibold text-emerald-800">Filtered Udhar Repaid</span>
              <span className="font-extrabold text-emerald-900">{formatINR(registerStats.udharRepaid)}</span>
            </div>
          </div>

          <DataTable<LabourTransaction>
            data={filteredTx}
            columns={txColumns}
            keyField={(t) => t.id}
            searchPlaceholder="Search labour, mode, remarks..."
            searchFilter={(t, q) => {
              const lb = labours.find((l) => l.id === t.labourId);
              return `${lb?.name || ''} ${t.paymentMode} ${t.remarks || ''} ${t.date}`
                .toLowerCase()
                .includes(q.toLowerCase());
            }}
            emptyMessage="No labour entries found. Record daily payments or udhar entries using '+ Daily Payment' or '+ Udhar / Repay'."
          />
        </div>
      )}

      {/* ADD / EDIT LABOUR MODAL */}
      <Modal
        open={labourModalOpen}
        onClose={() => setLabourModalOpen(false)}
        title={editingLabour ? `Edit Labour — ${editingLabour.labourCode}` : 'Add New Labour'}
        subtitle="Add worker details for daily wage & udhar tracking."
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Daily Wage Rate (₹/Day)</label>
              <input
                type="number"
                min={0}
                step="1"
                value={dailyWage || ''}
                onChange={(e) => setDailyWage(Number(e.target.value))}
                placeholder="e.g. 500"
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

      {/* ADD / EDIT DAILY PAYMENT OR UDHAR MODAL */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={editingTx ? 'Edit Labour Entry' : 'Record Daily Payment / Udhar'}
        subtitle="Record everyday wage paid, new Udhar taken, or Udhar repayment."
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Select Labour *</label>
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
                onChange={(e) => {
                  const id = e.target.value;
                  setTxLabourId(id);
                  const lb = labours.find((l) => l.id === id);
                  const st = getLabourStats(state, id, todayISO);
                  if (txType === 'DAILY_PAY' && lb && lb.dailyWage > 0) {
                    setTxAmount(lb.dailyWage);
                  } else if (txType === 'UDHAR_REPAID' && st.udharBalance > 0) {
                    setTxAmount(st.udharBalance);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="">-- Select Worker --</option>
                {labours.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.labourCode}) — {l.role}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedTxWorker && selectedTxStats && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-slate-800">{selectedTxWorker.name}</span>
                <span className="text-slate-500 ml-2">
                  Total Daily Paid: <strong>{formatINR(selectedTxStats.totalDailyPaid)}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-rose-700 font-semibold">
                  Udhar Liya: {formatINR(selectedTxStats.totalUdharTaken)}
                </span>
                <span className="text-emerald-700 font-semibold">
                  De Diye: {formatINR(selectedTxStats.totalUdharRepaid)}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold">
                  Baki: {formatINR(selectedTxStats.udharBalance)}
                </span>
              </div>
            </div>
          )}

          {/* Entry Type Toggle */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Entry Type *</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'DAILY_PAY',
                    title: 'Daily Payment',
                    desc: 'Everyday paise diye',
                    active: 'bg-[#00254f] text-white border-[#00254f]',
                  },
                  {
                    id: 'UDHAR_GIVEN',
                    title: 'Udhar Taken',
                    desc: 'Advance / Udhar liya',
                    active: 'bg-rose-600 text-white border-rose-600',
                  },
                  {
                    id: 'UDHAR_REPAID',
                    title: 'Udhar Repaid',
                    desc: 'Udhar wapas de diya',
                    active: 'bg-emerald-600 text-white border-emerald-600',
                  },
                ] as { id: LabourEntryType; title: string; desc: string; active: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTxType(opt.id);
                    if (opt.id === 'DAILY_PAY' && selectedTxWorker && selectedTxWorker.dailyWage > 0) {
                      setTxAmount(selectedTxWorker.dailyWage);
                    } else if (opt.id === 'UDHAR_REPAID' && selectedTxStats && selectedTxStats.udharBalance > 0) {
                      setTxAmount(selectedTxStats.udharBalance);
                    }
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    txType === opt.id
                      ? opt.active
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.title}</p>
                  <p className={`text-[10px] mt-0.5 ${txType === opt.id ? 'opacity-85' : 'text-slate-400'}`}>
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Amount (₹) *</label>
                {txType === 'UDHAR_REPAID' && selectedTxStats && selectedTxStats.udharBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setTxAmount(selectedTxStats.udharBalance)}
                    className="text-[11px] font-bold text-emerald-700 hover:underline"
                  >
                    Full Baki ({formatINR(selectedTxStats.udharBalance)})
                  </button>
                )}
              </div>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={txAmount || ''}
                onChange={(e) => setTxAmount(Number(e.target.value))}
                placeholder="e.g. 500"
                className="w-full px-3 py-2 text-sm font-bold border border-slate-200 rounded-xl"
              />
            </div>

            <PaymentModeSelector
              label="Payment Mode"
              value={txPaymentMode}
              onChange={(m) => setTxPaymentMode(m)}
            />

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks / Note</label>
              <input
                value={txRemarks}
                onChange={(e) => setTxRemarks(e.target.value)}
                placeholder={
                  txType === 'UDHAR_GIVEN'
                    ? 'Reason for Udhar'
                    : txType === 'UDHAR_REPAID'
                    ? 'Repayment / Salary cut'
                    : 'e.g. Today roji / overtime'
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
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
              disabled={!txLabourId || Number(txAmount) <= 0}
              className="px-5 py-2 text-xs font-bold text-white bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-50 rounded-xl"
            >
              {editingTx ? 'Update Entry' : 'Save Entry'}
            </button>
          </div>
        </form>
      </Modal>

      {/* WORKER KHATA / FULL HISTORY MODAL */}
      <Modal
        open={Boolean(khataLabour)}
        onClose={() => setKhataLabourId(null)}
        title={khataLabour ? `${khataLabour.name} (${khataLabour.labourCode}) — Khata` : ''}
        subtitle={khataLabour ? `${khataLabour.role}${khataLabour.mobile ? ` • ${khataLabour.mobile}` : ''}` : ''}
        maxWidth="4xl"
      >
        {khataLabour && khataStats && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <p className="text-[11px] font-semibold text-blue-700">Total Daily Paid</p>
                <p className="text-lg font-extrabold text-blue-900 mt-0.5 tabular-nums">
                  {formatINR(khataStats.totalDailyPaid)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <p className="text-[11px] font-semibold text-rose-700">Total Udhar Liya</p>
                <p className="text-lg font-extrabold text-rose-900 mt-0.5 tabular-nums">
                  {formatINR(khataStats.totalUdharTaken)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <p className="text-[11px] font-semibold text-emerald-700">Total De Diye</p>
                <p className="text-lg font-extrabold text-emerald-900 mt-0.5 tabular-nums">
                  {formatINR(khataStats.totalUdharRepaid)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#00254f] text-white">
                <p className="text-[11px] font-semibold text-blue-200">Udhar Baki</p>
                <p className="text-lg font-extrabold text-[#fe7702] mt-0.5 tabular-nums">
                  {formatINR(khataStats.udharBalance)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 no-print">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openNewTx(khataLabour.id, 'DAILY_PAY')}
                  className="px-3 py-1.5 rounded-xl bg-[#00254f] text-white text-xs font-bold"
                >
                  + Daily Payment
                </button>
                <button
                  type="button"
                  onClick={() => openNewTx(khataLabour.id, 'UDHAR_GIVEN')}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold"
                >
                  + Give Udhar
                </button>
                {khataStats.udharBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => openNewTx(khataLabour.id, 'UDHAR_REPAID')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold"
                  >
                    + Repay Udhar
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5 text-left">Date</th>
                      <th className="px-3 py-2.5 text-left">Type</th>
                      <th className="px-3 py-2.5 text-left">Mode</th>
                      <th className="px-3 py-2.5 text-left">Remarks</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                      <th className="px-3 py-2.5 text-right">Udhar Baki</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {khataEntries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No entries recorded for {khataLabour.name} yet.
                        </td>
                      </tr>
                    ) : (
                      khataEntries.map(({ tx, runningUdhar }) => {
                        const meta = getEntryTypeMeta(tx.entryType);
                        return (
                          <tr key={tx.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-semibold text-slate-700">{formatDate(tx.date)}</td>
                            <td className="px-3 py-2">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-600">{tx.paymentMode}</td>
                            <td className="px-3 py-2 text-slate-500">{tx.remarks || '-'}</td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums">{formatINR(tx.amount)}</td>
                            <td className="px-3 py-2 text-right font-extrabold text-[#00254f] tabular-nums">
                              {formatINR(runningUdhar)}
                            </td>
                          </tr>
                        );
                      })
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
