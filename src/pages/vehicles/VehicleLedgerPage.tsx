import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Truck,
  Calendar,
  Layers,
  ListFilter,
  ArrowDownToLine,
  ArrowUpFromLine,
  Receipt,
  FileText,
  CalendarDays,
  X,
  Pencil,
  Download,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { InwardTransaction, OutwardTransaction } from '../../types/erp';
import { getAllVehicleTrips, getVehicleStats, VehicleTripRecord } from '../../utils/calculations';
import { VehicleTripEditModal } from '../../components/vehicles/VehicleTripEditModal';
import { exportToCSV, formatDate, formatINR, formatNumber, formatWeight, getTodayISO } from '../../utils/format';
import { StatusBadge } from '../../components/ui/StatusBadge';
import {
  DateFilterControl,
  DateFilterValue,
  EMPTY_DATE_FILTER,
  matchesDateFilter,
} from '../../components/ui/DataTable';

export const VehicleLedgerPage: React.FC = () => {
  const { state } = useERP();
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get('id') || state.vehicles[0]?.id || '';
  const [selectedId, setSelectedId] = useState(initialId);

  // Date Filtering & View Mode State
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(EMPTY_DATE_FILTER);
  const [viewMode, setViewMode] = useState<'grouped' | 'list'>('grouped');

  // Edit Inward / Outward Trip Modal State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingInward, setEditingInward] = useState<InwardTransaction | null>(null);
  const [editingOutward, setEditingOutward] = useState<OutwardTransaction | null>(null);

  const handleEditTrip = (t: VehicleTripRecord) => {
    if (t.tripType === 'Inward') {
      const inw = state.inwardTransactions.find(
        (i) => i.id === t.sourceId || i.inwardNumber === t.referenceNumber
      );
      if (inw) {
        setEditingInward(inw);
        setEditingOutward(null);
        setEditModalOpen(true);
      }
    } else {
      const out = state.outwardTransactions.find(
        (o) => o.id === t.sourceId || o.outwardNumber === t.referenceNumber
      );
      if (out) {
        setEditingOutward(out);
        setEditingInward(null);
        setEditModalOpen(true);
      }
    }
  };

  const stats = selectedId ? getVehicleStats(state, selectedId) : null;

  // All trips for this vehicle
  const allTrips = useMemo(() => {
    if (!stats) return [];
    return getAllVehicleTrips(state)
      .filter(
        (t) =>
          t.vehicleId === selectedId ||
          t.vehicleNumber.toUpperCase() === stats.vehicle.vehicleNumber.toUpperCase()
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state, selectedId, stats]);

  // All expenses for this vehicle
  const allExpenses = useMemo(() => {
    return state.vehicleExpenses
      .filter((e) => e.vehicleId === selectedId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.vehicleExpenses, selectedId]);

  // Filtered by date
  const trips = useMemo(() => {
    return allTrips.filter((t) => matchesDateFilter(t.date, dateFilter));
  }, [allTrips, dateFilter]);

  const expenses = useMemo(() => {
    return allExpenses.filter((e) => matchesDateFilter(e.date, dateFilter));
  }, [allExpenses, dateFilter]);

  const isDateFiltered =
    dateFilter.mode !== 'all' &&
    (Boolean(dateFilter.singleDate) || Boolean(dateFilter.dateFrom) || Boolean(dateFilter.dateTo));

  // Period / Filtered summary
  const summary = useMemo(() => {
    const inwardTrips = trips.filter((t) => t.tripType === 'Inward').length;
    const outwardTrips = trips.filter((t) => t.tripType === 'Outward').length;
    const rawMaterialTransportedKg = trips.reduce((s, t) => s + (t.rawKg || 0), 0);
    const bricksTransported = trips.reduce((s, t) => s + (t.bricksCount || 0), 0);
    const totalExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);
    const initialCost = stats ? stats.vehicle.purchaseCost + stats.vehicle.additionalCost : 0;
    const totalVehicleCost = initialCost + (isDateFiltered ? totalExpenses : stats?.totalExpenses || 0);

    return {
      totalTrips: trips.length,
      inwardTrips,
      outwardTrips,
      rawMaterialTransportedKg,
      bricksTransported,
      initialCost,
      totalExpenses,
      totalVehicleCost,
    };
  }, [trips, expenses, stats, isDateFiltered]);

  // Grouped by Date (descending)
  const dateWiseGroups = useMemo(() => {
    const datesSet = new Set<string>();
    trips.forEach((t) => datesSet.add(t.date.slice(0, 10)));
    expenses.forEach((e) => datesSet.add(e.date.slice(0, 10)));

    const sortedDates = Array.from(datesSet).sort((a, b) => b.localeCompare(a));

    return sortedDates.map((dateStr) => {
      const dayTrips = trips.filter((t) => t.date.slice(0, 10) === dateStr);
      const dayExpenses = expenses.filter((e) => e.date.slice(0, 10) === dateStr);
      const dayInward = dayTrips.filter((t) => t.tripType === 'Inward').length;
      const dayOutward = dayTrips.filter((t) => t.tripType === 'Outward').length;
      const dayRawKg = dayTrips.reduce((s, t) => s + (t.rawKg || 0), 0);
      const dayBricks = dayTrips.reduce((s, t) => s + (t.bricksCount || 0), 0);
      const dayExpenseTotal = dayExpenses.reduce((s, e) => s + (e.amount || 0), 0);

      return {
        dateStr,
        dayTrips,
        dayExpenses,
        dayInward,
        dayOutward,
        dayRawKg,
        dayBricks,
        dayExpenseTotal,
      };
    });
  }, [trips, expenses]);

  // Quick Date Preset Handlers
  const handleSetPreset = (preset: 'today' | 'this_month' | 'all') => {
    if (preset === 'all') {
      setDateFilter(EMPTY_DATE_FILTER);
    } else if (preset === 'today') {
      const today = getTodayISO();
      setDateFilter({
        mode: 'single',
        singleDate: today,
        dateFrom: '',
        dateTo: '',
      });
    } else if (preset === 'this_month') {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const startOfMonth = `${y}-${m}-01`;
      const today = getTodayISO();
      setDateFilter({
        mode: 'range',
        singleDate: '',
        dateFrom: startOfMonth,
        dateTo: today,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Truck className="w-6 h-6 text-blue-600" />
            Vehicle Profile & Ledger
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Inspect date-wise trips, transported raw materials/bricks, and operating expenses for any vehicle.
          </p>
        </div>

        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="px-4 py-2.5 text-sm font-bold bg-white border border-slate-200 rounded-xl shadow-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
        >
          {state.vehicles.length === 0 ? (
            <option value="">No vehicles added yet</option>
          ) : (
            state.vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.vehicleNumber} — {v.vehicleName} ({v.type})
              </option>
            ))
          )}
        </select>
      </div>

      {!stats ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No vehicles registered yet. Add a vehicle in Vehicle Management to inspect its trip and expense ledger.
        </div>
      ) : (
        <>
          {/* Date Filter & View Mode Controls Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5 mr-1">
                <CalendarDays className="w-4 h-4 text-blue-600" /> Date Filter:
              </span>

              {/* Quick Presets */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleSetPreset('all')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                    dateFilter.mode === 'all'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Dates
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('today')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                    dateFilter.mode === 'single' && dateFilter.singleDate === getTodayISO()
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('this_month')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                    dateFilter.mode === 'range' &&
                    dateFilter.dateFrom.endsWith('-01') &&
                    dateFilter.dateTo === getTodayISO()
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  This Month
                </button>
              </div>

              {/* Standard Date Control (Custom Particular Date / Range) */}
              <DateFilterControl value={dateFilter} onChange={setDateFilter} />

              {isDateFiltered && (
                <button
                  type="button"
                  onClick={() => setDateFilter(EMPTY_DATE_FILTER)}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 font-semibold px-2 py-1 bg-rose-50 rounded-lg transition-colors"
                >
                  <X className="w-3 h-3" /> Reset Filter
                </button>
              )}
            </div>

            {/* View Mode Toggle + Export */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setViewMode('grouped')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    viewMode === 'grouped'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" /> Date Wise View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    viewMode === 'list'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListFilter className="w-3.5 h-3.5" /> List View
                </button>
              </div>
              <button
                type="button"
                disabled={trips.length === 0 && expenses.length === 0}
                onClick={() => {
                  const headers = [
                    'Date',
                    'Record Type',
                    'Reference / Category',
                    'Item / Description',
                    'Party',
                    'Challan No.',
                    'Vehicle No.',
                    'Driver',
                    'Quantity',
                    'Expense Amount (INR)',
                  ];
                  const tripRows = trips.map((t) => {
                    const party = state.parties.find((p) => p.id === t.partyId);
                    return [
                      t.date,
                      `${t.tripType} Trip`,
                      t.referenceNumber,
                      t.itemName,
                      party?.partyName || 'Direct',
                      t.challanNumber || '',
                      t.vehicleNumber || '',
                      t.driverName || '',
                      t.quantityDisplay,
                      0,
                    ];
                  });
                  const expRows = expenses.map((e) => [
                    e.date,
                    'Operating Expense',
                    e.category,
                    e.description || 'Vehicle expense',
                    '',
                    '',
                    stats.vehicle.vehicleNumber,
                    '',
                    '',
                    e.amount,
                  ]);
                  const combined = [...tripRows, ...expRows].sort((a, b) =>
                    String(b[0]).localeCompare(String(a[0]))
                  );
                  exportToCSV(
                    `vehicle-ledger-${stats.vehicle.vehicleNumber}-${getTodayISO()}.csv`,
                    headers,
                    combined
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 text-xs font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none"
                title="Export Vehicle Trips & Expenses to CSV (Excel compatible)"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
          </div>

          {/* Metric Stat Cards (Period-Sensitive) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              {
                label: isDateFiltered ? 'Trips (Period)' : 'Total Trips',
                val: String(summary.totalTrips),
                sub: `In: ${summary.inwardTrips} • Out: ${summary.outwardTrips}`,
              },
              { label: 'Inward Trips', val: String(summary.inwardTrips) },
              { label: 'Outward Trips', val: String(summary.outwardTrips) },
              { label: 'Raw Transported', val: formatWeight(summary.rawMaterialTransportedKg) },
              { label: 'Bricks Transported', val: formatNumber(summary.bricksTransported) },
              { label: 'Initial Cost', val: formatINR(summary.initialCost) },
              {
                label: isDateFiltered ? 'Expenses (Period)' : 'Total Expenses',
                val: formatINR(summary.totalExpenses),
                color: 'text-rose-600',
              },
              {
                label: 'Total Vehicle Cost',
                val: formatINR(summary.totalVehicleCost),
                color: 'text-blue-700',
              },
            ].map((c) => (
              <div key={c.label} className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs">
                <p className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">{c.label}</p>
                <p className={`text-base font-extrabold mt-1 tabular-nums ${c.color || 'text-slate-900'}`}>
                  {c.val}
                </p>
                {c.sub && <p className="text-[10px] text-slate-400 mt-0.5">{c.sub}</p>}
              </div>
            ))}
          </div>

          {/* Content Views */}
          {viewMode === 'grouped' ? (
            /* ================= DATE-WISE GROUPED VIEW ================= */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-600" />
                  Date-Wise Activity Timeline ({dateWiseGroups.length} Active Days)
                </h2>
                <StatusBadge status={stats.vehicle.type} />
              </div>

              {dateWiseGroups.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  <p className="font-semibold text-slate-700">No trips or expenses found for the selected date range.</p>
                  {isDateFiltered && (
                    <button
                      type="button"
                      onClick={() => setDateFilter(EMPTY_DATE_FILTER)}
                      className="mt-3 text-xs text-blue-600 font-bold hover:underline"
                    >
                      Show All Dates
                    </button>
                  )}
                </div>
              ) : (
                dateWiseGroups.map((group) => (
                  <div
                    key={group.dateStr}
                    className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                  >
                    {/* Date Header Banner */}
                    <div className="px-5 py-3 bg-gradient-to-r from-slate-50 via-slate-50/70 to-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-50 border border-blue-200/80 text-xs font-bold text-blue-800">
                          <Calendar className="w-3.5 h-3.5 text-blue-600" />
                          {formatDate(group.dateStr)}
                        </span>
                        <span className="text-xs font-bold text-slate-700">
                          {group.dayTrips.length} {group.dayTrips.length === 1 ? 'Trip' : 'Trips'}
                        </span>
                      </div>

                      {/* Daily Summary Badges */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {group.dayInward > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[11px] border border-indigo-200/60">
                            Inward: {group.dayInward}
                          </span>
                        )}
                        {group.dayOutward > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px] border border-emerald-200/60">
                            Outward: {group.dayOutward}
                          </span>
                        )}
                        {group.dayRawKg > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                            Raw: {formatWeight(group.dayRawKg)}
                          </span>
                        )}
                        {group.dayBricks > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                            Bricks: {formatNumber(group.dayBricks)}
                          </span>
                        )}
                        {group.dayExpenseTotal > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[11px] border border-rose-200/60">
                            Expenses: {formatINR(group.dayExpenseTotal)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Day Records Body */}
                    <div className="divide-y divide-slate-100">
                      {/* Trips on this day */}
                      {group.dayTrips.map((t) => {
                        const party = state.parties.find((p) => p.id === t.partyId);
                        return (
                          <div
                            key={t.id}
                            className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-50/50 transition-colors"
                          >
                            <div className="flex items-start gap-3">
                              <span
                                className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${
                                  t.tripType === 'Inward'
                                    ? 'bg-indigo-50 text-indigo-600'
                                    : 'bg-emerald-50 text-emerald-600'
                                }`}
                              >
                                {t.tripType === 'Inward' ? (
                                  <ArrowDownToLine className="w-4 h-4" />
                                ) : (
                                  <ArrowUpFromLine className="w-4 h-4" />
                                )}
                              </span>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-slate-900">{t.referenceNumber}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      t.tripType === 'Inward'
                                        ? 'bg-indigo-50 text-indigo-700'
                                        : 'bg-emerald-50 text-emerald-700'
                                    }`}
                                  >
                                    {t.tripType} (Trip)
                                  </span>
                                  {t.challanNumber && (
                                    <span className="text-[11px] text-slate-400">
                                      Challan: <strong className="text-slate-600">{t.challanNumber}</strong>
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-700 font-medium mt-0.5">
                                  {t.itemName} <span className="text-slate-300">•</span>{' '}
                                  <span className="text-slate-600">{party?.partyName || 'Direct'}</span>
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 text-right">
                              <span className="font-extrabold text-sm text-slate-900 tabular-nums">
                                {t.quantityDisplay}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleEditTrip(t)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
                                title={`Edit ${t.tripType} (${t.referenceNumber})`}
                              >
                                <Pencil className="w-3 h-3" /> Edit
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {/* Expenses on this day */}
                      {group.dayExpenses.map((e) => (
                        <div
                          key={e.id}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs bg-rose-50/20 hover:bg-rose-50/40 transition-colors"
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 p-1.5 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                              <Receipt className="w-4 h-4" />
                            </span>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">{e.category}</span>
                                <span className="px-2 py-0.2 rounded-full text-[10px] font-semibold bg-rose-100/70 text-rose-800">
                                  Operating Expense
                                </span>
                              </div>
                              <p className="text-slate-600 mt-0.5">{e.description || 'Vehicle expense'}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-sm text-rose-600 tabular-nums">
                              {formatINR(e.amount)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            /* ================= DUAL COLUMN LIST VIEW ================= */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Trip History */}
              <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                  <h2 className="text-sm font-bold text-slate-900">Trip History ({trips.length})</h2>
                  <StatusBadge status={stats.vehicle.type} />
                </div>
                <div className="max-h-[32rem] overflow-y-auto divide-y divide-slate-100">
                  {trips.length === 0 ? (
                    <p className="p-6 text-xs text-slate-400 text-center">No trips recorded for this vehicle.</p>
                  ) : (
                    trips.map((t) => {
                      const party = state.parties.find((p) => p.id === t.partyId);
                      return (
                        <div
                          key={t.id}
                          className="px-5 py-3 flex items-center justify-between text-xs hover:bg-slate-50/50 transition-colors"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900">{t.referenceNumber}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  t.tripType === 'Inward'
                                    ? 'bg-indigo-50 text-indigo-700'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {t.tripType}
                              </span>
                            </div>
                            <p className="text-slate-600 mt-0.5">
                              {t.itemName} • {party?.partyName || 'Direct'}
                            </p>
                            <p className="text-slate-400">
                              {formatDate(t.date)} • Challan: {t.challanNumber || '-'}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-slate-900">{t.quantityDisplay}</span>
                            <button
                              type="button"
                              onClick={() => handleEditTrip(t)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
                              title={`Edit ${t.tripType} (${t.referenceNumber})`}
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Expense Ledger */}
              <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                  <h2 className="text-sm font-bold text-slate-900">Expense Ledger ({expenses.length})</h2>
                  <span className="text-xs font-bold text-rose-600">{formatINR(summary.totalExpenses)}</span>
                </div>
                <div className="max-h-[32rem] overflow-y-auto divide-y divide-slate-100">
                  {expenses.length === 0 ? (
                    <p className="p-6 text-xs text-slate-400 text-center">No expenses logged for this vehicle.</p>
                  ) : (
                    expenses.map((e) => (
                      <div
                        key={e.id}
                        className="px-5 py-3 flex items-center justify-between text-xs hover:bg-slate-50/50 transition-colors"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{e.category}</span>
                            <span className="text-slate-400">{formatDate(e.date)}</span>
                          </div>
                          <p className="text-slate-600 mt-0.5">{e.description || 'Vehicle expense'}</p>
                        </div>
                        <span className="font-bold text-rose-600">{formatINR(e.amount)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <VehicleTripEditModal
        open={editModalOpen}
        onClose={() => {
          setEditModalOpen(false);
          setEditingInward(null);
          setEditingOutward(null);
        }}
        editingInward={editingInward}
        editingOutward={editingOutward}
      />
    </div>
  );
};
