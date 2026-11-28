import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getAllVehicleTrips, getVehicleStats } from '../../utils/calculations';
import { formatDate, formatINR, formatNumber, formatWeight } from '../../utils/format';
import { StatusBadge } from '../../components/ui/StatusBadge';

export const VehicleLedgerPage: React.FC = () => {
  const { state } = useERP();
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get('id') || state.vehicles[0]?.id || '';
  const [selectedId, setSelectedId] = useState(initialId);

  const stats = selectedId ? getVehicleStats(state, selectedId) : null;

  const trips = useMemo(() => {
    if (!stats) return [];
    return getAllVehicleTrips(state).filter(
      (t) => t.vehicleId === selectedId || t.vehicleNumber.toUpperCase() === stats.vehicle.vehicleNumber.toUpperCase()
    );
  }, [state, selectedId, stats]);

  const expenses = useMemo(
    () => state.vehicleExpenses.filter((e) => e.vehicleId === selectedId).sort((a, b) => b.date.localeCompare(a.date)),
    [state.vehicleExpenses, selectedId]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Truck className="w-6 h-6 text-blue-600" />
            Vehicle Profile & Ledger
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Inspect trips, transported quantities, capital cost, and operating expenses for any vehicle.
          </p>
        </div>

        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="px-4 py-2.5 text-sm font-bold bg-white border border-slate-200 rounded-xl shadow-xs"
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

      {!stats && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No vehicles registered yet. Add a vehicle in Vehicle Management to inspect its trip and expense ledger.
        </div>
      )}

      {stats && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              { label: 'Total Trips', val: String(stats.totalTrips) },
              { label: 'Inward Trips', val: String(stats.inwardTrips) },
              { label: 'Outward Trips', val: String(stats.outwardTrips) },
              { label: 'Raw Transported', val: formatWeight(stats.rawMaterialTransportedKg) },
              { label: 'Bricks Transported', val: formatNumber(stats.bricksTransported) },
              { label: 'Initial Cost', val: formatINR(stats.vehicle.purchaseCost + stats.vehicle.additionalCost) },
              { label: 'Total Expenses', val: formatINR(stats.totalExpenses) },
              { label: 'Total Vehicle Cost', val: formatINR(stats.totalVehicleCost) },
            ].map((c) => (
              <div key={c.label} className="bg-white rounded-2xl p-3.5 border border-slate-200/80">
                <p className="text-[10px] font-bold uppercase text-slate-500">{c.label}</p>
                <p className="text-base font-extrabold text-slate-900 mt-1 tabular-nums">{c.val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Trip History */}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h2 className="text-sm font-bold text-slate-900">Trip History ({trips.length})</h2>
                <StatusBadge status={stats.vehicle.type} />
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                {trips.length === 0 ? (
                  <p className="p-6 text-xs text-slate-400 text-center">No trips recorded for this vehicle.</p>
                ) : (
                  trips.map((t) => {
                    const party = state.parties.find((p) => p.id === t.partyId);
                    return (
                      <div key={t.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">{t.referenceNumber}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${t.tripType === 'Inward' ? 'bg-indigo-50 text-indigo-700' : 'bg-blue-50 text-blue-700'}`}>
                              {t.tripType}
                            </span>
                          </div>
                          <p className="text-slate-600 mt-0.5">{t.itemName} • {party?.partyName}</p>
                          <p className="text-slate-400">{formatDate(t.date)} • Challan: {t.challanNumber || '-'}</p>
                        </div>
                        <span className="font-bold text-slate-900">{t.quantityDisplay}</span>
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
                <span className="text-xs font-bold text-rose-600">{formatINR(stats.totalExpenses)}</span>
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                {expenses.length === 0 ? (
                  <p className="p-6 text-xs text-slate-400 text-center">No expenses logged for this vehicle.</p>
                ) : (
                  expenses.map((e) => (
                    <div key={e.id} className="px-5 py-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{e.category}</span>
                          <span className="text-slate-400">{formatDate(e.date)}</span>
                        </div>
                        <p className="text-slate-600 mt-0.5">{e.description}</p>
                      </div>
                      <span className="font-bold text-rose-600">{formatINR(e.amount)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
