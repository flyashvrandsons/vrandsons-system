import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  Factory,
  Package,
  ShoppingCart,
  Receipt,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Truck,
  Wrench,
  Plus,
  Wallet,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useERP } from '../context/ERPContext';
import {
  getDashboardMetrics,
  getMonthlyLabourCostSeries,
  getPartyFinancialSummary,
} from '../utils/calculations';
import { exportToCSV, formatDate, formatINR, formatNumber, formatWeight, getTodayISO } from '../utils/format';
import { StatCard } from '../components/ui/StatCard';

export const DashboardPage: React.FC = () => {
  const { state } = useERP();
  const navigate = useNavigate();
  const metrics = useMemo(() => getDashboardMetrics(state), [state]);
  const labourCostSeries = useMemo(() => getMonthlyLabourCostSeries(state), [state]);
  const latestLabourCost = useMemo(() => {
    const withData = labourCostSeries.filter((m) => m.bricksProduced > 0 && m.labourPaid > 0);
    return withData[withData.length - 1] || labourCostSeries[labourCostSeries.length - 1] || null;
  }, [labourCostSeries]);

  // Monthly aggregation across Aug, Sep, Oct, Nov (or dynamic sorted YYYY-MM keys)
  const monthlySeries = useMemo(() => {
    const map = new Map<
      string,
      {
        monthKey: string;
        label: string;
        inwardTon: number;
        consumedTon: number;
        produced: number;
        dispatched: number;
        purchase: number;
        sales: number;
        received: number;
        paid: number;
      }
    >();

    const ensure = (isoDate: string) => {
      const k = isoDate.slice(0, 7);
      if (!map.has(k)) {
        const [y, m] = k.split('-');
        const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const label = `${names[Math.max(0, Number(m) - 1)]} ${y.slice(2)}`;
        map.set(k, {
          monthKey: k,
          label,
          inwardTon: 0,
          consumedTon: 0,
          produced: 0,
          dispatched: 0,
          purchase: 0,
          sales: 0,
          received: 0,
          paid: 0,
        });
      }
      return map.get(k)!;
    };

    for (const t of state.inwardTransactions) ensure(t.date).inwardTon += t.normalizedKg / 1000;
    for (const p of state.productionTransactions) {
      const row = ensure(p.date);
      row.consumedTon += p.normalizedConsumedKg / 1000;
      row.produced += p.netGoodBricks;
    }
    for (const o of state.outwardTransactions) ensure(o.date).dispatched += o.quantity;
    for (const b of state.purchaseBills) ensure(b.date).purchase += b.finalAmount;
    for (const i of state.salesInvoices) ensure(i.date).sales += i.finalAmount;
    for (const r of state.customerPayments) ensure(r.date).received += r.amount;
    for (const p of state.supplierPayments) ensure(p.date).paid += p.amount;

    return Array.from(map.values())
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .map((r) => ({
        ...r,
        inwardTon: Math.round(r.inwardTon * 10) / 10,
        consumedTon: Math.round(r.consumedTon * 10) / 10,
      }));
  }, [state]);

  // Receivables vs Payables top parties
  const recVsPayData = useMemo(() => {
    return state.parties
      .map((p) => {
        const f = getPartyFinancialSummary(state, p.id)!;
        return {
          name: p.partyName.split(' ').slice(0, 2).join(' '),
          Receivable: f.outstandingReceivable,
          Payable: f.outstandingPayable,
        };
      })
      .filter((d) => d.Receivable > 0 || d.Payable > 0);
  }, [state]);

  const netPositive = metrics.netOutstandingPosition >= 0;

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Business Overview Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live brick kiln operations, inventory, billing & strict receivable/payable positions ({state.settings.financialYear}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const headers = ['Section / Metric', 'Value', 'Details / Period'];
            const kpiRows: (string | number)[][] = [
              ['Raw Material Received', formatWeight(metrics.totalRawMaterialReceivedKg), `${state.inwardTransactions.length} inward receipts`],
              ['Raw Material Consumed', formatWeight(metrics.totalRawMaterialConsumedKg), `${state.productionTransactions.length} production runs`],
              ['Bricks Manufactured', `${metrics.totalBricksManufactured} PCS`, 'Net good bricks produced'],
              ['Bricks Dispatched', `${metrics.totalBricksDispatched} PCS`, `${state.outwardTransactions.length} outward deliveries`],
              ['Available Bricks', `${metrics.availableFinishedBricks} PCS`, 'Across all brick types'],
              ['Total Purchase Amount', metrics.totalPurchaseAmount, `${state.purchaseBills.length} purchase records`],
              ['Total Sales Amount', metrics.totalSalesAmount, `${state.salesInvoices.length} sales records`],
              ['Payments Received', metrics.paymentsReceived, `${state.customerPayments.length} customer receipts`],
              ['Payments Made', metrics.paymentsMade, `${state.supplierPayments.length} supplier payments`],
              ['Outstanding Receivables', metrics.outstandingReceivables, 'Customers owe us'],
              ['Outstanding Payables', metrics.outstandingPayables, 'We owe suppliers'],
              ['Net Outstanding Position', metrics.netOutstandingPosition, netPositive ? 'Net Receivable' : 'Net Payable'],
              ['Vehicle Expenses', metrics.totalVehicleExpenses, `${state.vehicleExpenses.length} fleet expense logs`],
              ['Machinery Cost', metrics.totalMachineryCost, `${(state.machines || []).length} machines`],
            ];
            const monthlyHeader: (string | number)[][] = [
              ['', '', ''],
              ['--- MONTHLY SUMMARY ---', '', ''],
              ['Month', 'Inward (TON) / Consumed (TON) / Produced / Dispatched', 'Purchase / Sales / Received / Paid'],
              ...monthlySeries.map((m) => [
                m.label,
                `In: ${m.inwardTon}T | Consumed: ${m.consumedTon}T | Produced: ${m.produced} | Dispatched: ${m.dispatched}`,
                `Purchase: ${m.purchase} | Sales: ${m.sales} | Received: ${m.received} | Paid: ${m.paid}`,
              ]),
            ];
            exportToCSV(`dashboard-overview-${getTodayISO()}.csv`, headers, [...kpiRows, ...monthlyHeader]);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 text-xs font-semibold transition-colors"
          title="Export Dashboard Overview to CSV (Excel compatible)"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {/* 9 Quick Actions */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-2.5">
          Quick Actions
        </p>
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Add Raw Material Inward', to: '/inventory/inward?new=1', dark: true },
            { label: 'Add Production', to: '/production/history?new=1', dark: false },
            { label: 'Add Finished Outward', to: '/inventory/outward?new=1', dark: true },
            { label: 'Add Customer', to: '/parties/customers?new=1', dark: false },
            { label: 'Add Supplier', to: '/parties/suppliers?new=1', dark: false },
            { label: 'Create Purchase Bill', to: '/inventory/inward?new=1', dark: false },
            { label: 'Create Sales Invoice', to: '/inventory/outward?new=1', dark: false },
            { label: 'Record Payment', to: '/sales/payments?new=1', dark: false },
            { label: 'Add Vehicle', to: '/vehicles?new=1', dark: false },
            { label: 'Add Machine / Cost', to: '/machinery?new=cost', dark: false },
          ].map((qa) => (
            <button
              key={qa.label}
              onClick={() => navigate(qa.to)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                qa.dark
                  ? 'bg-[#00254f] hover:bg-[#001d3f] text-white'
                  : 'bg-slate-100 hover:bg-blue-50 hover:text-[#00254f] text-slate-700'
              }`}
            >
              <Plus className={`w-3.5 h-3.5 ${qa.dark ? 'text-[#fe7702]' : ''}`} />
              {qa.label}
            </button>
          ))}
        </div>
      </div>

      {/* 12 Summary Cards — 3 rows x 4 columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          title="1. Raw Material Received"
          value={formatWeight(metrics.totalRawMaterialReceivedKg)}
          subtitle={`${state.inwardTransactions.length} inward receipts`}
          icon={<Boxes className="w-5 h-5" />}
          accent="blue"
          onClick={() => navigate('/inventory/inward')}
        />
        <StatCard
          title="2. Bricks Manufactured"
          value={`${formatNumber(metrics.totalBricksManufactured)} PCS`}
          subtitle="Net good bricks produced"
          icon={<Factory className="w-5 h-5" />}
          accent="emerald"
          onClick={() => navigate('/production/history')}
        />
        <StatCard
          title="3. Bricks Dispatched"
          value={`${formatNumber(metrics.totalBricksDispatched)} PCS`}
          subtitle={`${state.outwardTransactions.length} outward deliveries`}
          icon={<Truck className="w-5 h-5" />}
          accent="blue"
          onClick={() => navigate('/inventory/outward')}
        />
        <StatCard
          title="4. Available Bricks"
          value={`${formatNumber(metrics.availableFinishedBricks)} PCS`}
          subtitle="Across all brick types"
          icon={<Package className="w-5 h-5" />}
          accent="slate"
          onClick={() => navigate('/products')}
        />
        <StatCard
          title="5. Total Purchase Amt"
          value={formatINR(metrics.totalPurchaseAmount)}
          subtitle={`${state.purchaseBills.length} purchase records`}
          icon={<ShoppingCart className="w-5 h-5" />}
          accent="slate"
          onClick={() => navigate('/purchases')}
        />
        <StatCard
          title="6. Total Sales Amt"
          value={formatINR(metrics.totalSalesAmount)}
          subtitle={`${state.salesInvoices.length} sales records`}
          icon={<Receipt className="w-5 h-5" />}
          accent="blue"
          onClick={() => navigate('/sales')}
        />
        <StatCard
          title="7. Payments Received"
          value={formatINR(metrics.paymentsReceived)}
          subtitle={`${state.customerPayments.length} customer receipts`}
          icon={<ArrowDownLeft className="w-5 h-5" />}
          accent="emerald"
          onClick={() => navigate('/sales/payments')}
        />
        <StatCard
          title="8. Payments Made"
          value={formatINR(metrics.paymentsMade)}
          subtitle={`${state.supplierPayments.length} supplier payments`}
          icon={<ArrowUpRight className="w-5 h-5" />}
          accent="rose"
          onClick={() => navigate('/purchases/payments')}
        />
        <StatCard
          title="9. Outstanding Receivables"
          value={formatINR(metrics.outstandingReceivables)}
          subtitle="Customers owe us"
          icon={<Wallet className="w-5 h-5" />}
          accent="emerald"
          onClick={() => navigate('/accounts/receivables')}
        />
        <StatCard
          title="10. Outstanding Payables"
          value={formatINR(metrics.outstandingPayables)}
          subtitle="We owe suppliers"
          icon={<Wallet className="w-5 h-5" />}
          accent="rose"
          onClick={() => navigate('/accounts/payables')}
        />
        <StatCard
          title="11. Net Outstanding Position"
          value={
            netPositive
              ? `${formatINR(metrics.netOutstandingPosition)}`
              : `${formatINR(Math.abs(metrics.netOutstandingPosition))}`
          }
          subtitle={netPositive ? 'Net Receivable (Receivable > Payable)' : 'Net Payable (Payable > Receivable)'}
          icon={<Scale className="w-5 h-5" />}
          accent="dark"
          onClick={() => navigate('/accounts/net-balances')}
        />
        <StatCard
          title="12. Machinery Cost"
          value={formatINR(metrics.totalMachineryCost)}
          subtitle={`${(state.machines || []).length} machines • ${(state.machineryCosts || []).length} logs`}
          icon={<Wrench className="w-5 h-5" />}
          accent="amber"
          onClick={() => navigate('/machinery')}
        />
      </div>

      {/* 6 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Raw Material Inward */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">1. Raw Material Inward (TON)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="inwardTon" name="Inward (TON)" fill="#00254f" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Brick Production */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">2. Brick Production (Net Good PCS)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="produced" name="Produced Bricks" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Brick Dispatch */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">3. Brick Dispatch (Outward PCS)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="dispatched" name="Dispatched Bricks" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Purchase vs Sales */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">4. Purchase vs Sales (INR)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="purchase" name="Purchases" fill="#fe7702" radius={[6, 6, 0, 0]} />
                <Bar dataKey="sales" name="Sales" fill="#00254f" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 5: Payments Received vs Payments Made */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">5. Payments Received vs Payments Made (INR)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="received" name="Received" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="paid" name="Paid" fill="#ef4444" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 6: Receivables vs Payables */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">6. Party-wise Receivables vs Payables</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={recVsPayData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Receivable" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Payable" fill="#ef4444" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 7: Monthly Labour Cost Per Brick */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                7. Monthly Labour Cost Per Brick (₹ / Brick)
              </h3>
              <p className="text-xs text-slate-500">
                Monthly labour payout compared with bricks manufactured in each month
              </p>
            </div>
            <div className="flex items-center gap-2">
              {latestLabourCost && latestLabourCost.bricksProduced > 0 && (
                <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-orange-50 text-[#c85600] border border-orange-200 tabular-nums">
                  {latestLabourCost.label}: ₹{latestLabourCost.costPerBrick.toFixed(2)} / brick
                </span>
              )}
              <button
                type="button"
                onClick={() => navigate('/labour')}
                className="px-3 py-1 rounded-xl text-xs font-bold bg-[#00254f] text-white hover:bg-[#001d3f]"
              >
                Manage Labour →
              </button>
            </div>
          </div>

          {labourCostSeries.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <p className="text-xs font-semibold text-slate-600">
                No monthly labour payments or production batches recorded yet.
              </p>
              <button
                type="button"
                onClick={() => navigate('/labour?new=monthly')}
                className="mt-2 px-3 py-1.5 rounded-xl bg-[#00254f] text-white text-xs font-bold"
              >
                + Add Monthly Labour Payment
              </button>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={labourCostSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis
                    yAxisId="cost"
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <YAxis
                    yAxisId="paid"
                    orientation="right"
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) =>
                      v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`
                    }
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const row = payload[0].payload as (typeof labourCostSeries)[number];
                      return (
                        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-lg text-xs space-y-1">
                          <p className="font-extrabold text-slate-900">{row.fullLabel}</p>
                          <p className="font-bold text-[#fe7702]">
                            Cost / Brick: {row.bricksProduced > 0 ? `₹${row.costPerBrick.toFixed(2)}` : 'No bricks'}
                          </p>
                          <p className="text-[#00254f] font-semibold">
                            Labour Paid: {formatINR(row.labourPaid)}
                          </p>
                          <p className="text-emerald-700 font-semibold">
                            Bricks Manufactured: {formatNumber(row.bricksProduced)} PCS
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    yAxisId="paid"
                    dataKey="labourPaid"
                    name="Monthly Labour Paid (₹)"
                    fill="#00254f"
                    fillOpacity={0.22}
                    radius={[6, 6, 0, 0]}
                    barSize={38}
                  />
                  <Line
                    yAxisId="cost"
                    type="monotone"
                    dataKey="costPerBrick"
                    name="Cost Per Brick (₹)"
                    stroke="#fe7702"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#fe7702', strokeWidth: 2, stroke: '#ffffff' }}
                    activeDot={{ r: 7 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 7 Recent Activity Feeds */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* Recent Inward */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Inward Entries</h3>
            <button onClick={() => navigate('/inventory/inward')} className="text-xs font-semibold text-blue-600">View All</button>
          </div>
          <div className="space-y-2 text-xs">
            {state.inwardTransactions.slice(0, 4).map((t) => (
              <div key={t.id} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                <div>
                  <p className="font-semibold text-slate-800">{t.inwardNumber}</p>
                  <p className="text-slate-500">{state.rawMaterials.find((m) => m.id === t.rawMaterialId)?.name}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{t.quantity} {t.unit}</p>
                  <p className="text-slate-400">{formatDate(t.date)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Production */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Production</h3>
            <button onClick={() => navigate('/production/history')} className="text-xs font-semibold text-blue-600">View All</button>
          </div>
          <div className="space-y-2 text-xs">
            {state.productionTransactions.slice(0, 4).map((p) => (
              <div key={p.id} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                <div>
                  <p className="font-semibold text-slate-800">{p.batchNumber}</p>
                  <p className="text-slate-500">{state.products.find((pr) => pr.id === p.productId)?.name}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-emerald-700">+{formatNumber(p.netGoodBricks)}</p>
                  <p className="text-slate-400">{formatDate(p.date)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Outward */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Outward Entries</h3>
            <button onClick={() => navigate('/inventory/outward')} className="text-xs font-semibold text-blue-600">View All</button>
          </div>
          <div className="space-y-2 text-xs">
            {state.outwardTransactions.slice(0, 4).map((o) => (
              <div key={o.id} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                <div>
                  <p className="font-semibold text-slate-800">{o.outwardNumber}</p>
                  <p className="text-slate-500">{state.parties.find((p) => p.id === o.partyId)?.partyName}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-blue-700">{formatNumber(o.quantity)} PCS</p>
                  <p className="text-slate-400">{formatDate(o.date)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Purchase Records */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Purchase Records</h3>
            <button onClick={() => navigate('/purchases')} className="text-xs font-semibold text-blue-600">View All</button>
          </div>
          <div className="space-y-2 text-xs">
            {state.purchaseBills.slice(0, 4).map((b) => (
              <div key={b.id} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                <div>
                  <p className="font-semibold text-slate-800">{b.purchaseNumber}</p>
                  <p className="text-slate-500">{state.parties.find((p) => p.id === b.partyId)?.partyName}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{formatINR(b.finalAmount)}</p>
                  <p className="text-slate-400">{formatDate(b.date)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Sales Records */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Sales Records</h3>
            <button onClick={() => navigate('/sales')} className="text-xs font-semibold text-blue-600">View All</button>
          </div>
          <div className="space-y-2 text-xs">
            {state.salesInvoices.slice(0, 4).map((i) => (
              <div key={i.id} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                <div>
                  <p className="font-semibold text-slate-800">{i.invoiceNumber}</p>
                  <p className="text-slate-500">{state.parties.find((p) => p.id === i.partyId)?.partyName}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-blue-700">{formatINR(i.finalAmount)}</p>
                  <p className="text-slate-400">{formatDate(i.date)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Payments & Customers */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-slate-900">Recent Payments</h3>
              <button onClick={() => navigate('/accounts/payments')} className="text-xs font-semibold text-blue-600">View All</button>
            </div>
            <div className="space-y-1.5 text-xs">
              {state.customerPayments.slice(0, 2).map((p) => (
                <div key={p.id} className="flex justify-between py-1 border-b border-slate-100">
                  <span>{p.receiptNumber} (Recv)</span>
                  <span className="font-bold text-emerald-700">+{formatINR(p.amount)}</span>
                </div>
              ))}
              {state.supplierPayments.slice(0, 2).map((p) => (
                <div key={p.id} className="flex justify-between py-1 border-b border-slate-100 last:border-0">
                  <span>{p.paymentNumber} (Paid)</span>
                  <span className="font-bold text-rose-600">-{formatINR(p.amount)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-slate-900">Recent Customer Additions</h3>
              <button onClick={() => navigate('/parties/customers')} className="text-xs font-semibold text-blue-600">View All</button>
            </div>
            <div className="space-y-1.5 text-xs">
              {state.parties
                .filter((p) => p.type !== 'Supplier')
                .slice(0, 3)
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => navigate(`/parties/${p.id}`)}
                    className="w-full flex justify-between py-1 hover:text-blue-600 text-left"
                  >
                    <span className="font-semibold">{p.partyName}</span>
                    <span className="text-slate-400">{p.city}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
