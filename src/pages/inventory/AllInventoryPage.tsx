import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Plus, Pencil, Trash2, SlidersHorizontal } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getProductStock, getRawMaterialStock } from '../../utils/calculations';
import { formatNumber, formatWeight, getTodayISO, toKg } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { RawMaterial, StatusType, WeightUnit } from '../../types/erp';

export const AllInventoryPage: React.FC = () => {
  const { state, addRawMaterial, updateRawMaterial, deleteRawMaterial, addStockAdjustment, requestConfirm } = useERP();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'raw' | 'finished'>('raw');
  const [unitDisplay, setUnitDisplay] = useState<WeightUnit>('TON');

  // Raw material modal
  const [rmModal, setRmModal] = useState(false);
  const [editingRm, setEditingRm] = useState<RawMaterial | null>(null);
  const [rmCode, setRmCode] = useState('');
  const [rmName, setRmName] = useState('');
  const [rmCat, setRmCat] = useState('Clay & Soil');
  const [rmUnit, setRmUnit] = useState<WeightUnit>('TON');
  const [rmOpening, setRmOpening] = useState(0);
  const [rmMin, setRmMin] = useState(10);
  const [rmRate, setRmRate] = useState(800);
  const [rmStatus, setRmStatus] = useState<StatusType>('Active');

  // Stock adjustment modal
  const [adjModal, setAdjModal] = useState(false);
  const [adjType, setAdjType] = useState<'RawMaterial' | 'Product'>('RawMaterial');
  const [adjItemId, setAdjItemId] = useState('');
  const [adjDir, setAdjDir] = useState<'Add' | 'Deduct'>('Add');
  const [adjQty, setAdjQty] = useState(0);
  const [adjUnit, setAdjUnit] = useState<WeightUnit>('KG');
  const [adjRemarks, setAdjRemarks] = useState('');

  const rawRows = useMemo(
    () => state.rawMaterials.map((m) => getRawMaterialStock(state, m.id)!).filter(Boolean),
    [state]
  );

  const productRows = useMemo(
    () => state.products.map((p) => getProductStock(state, p.id)!).filter(Boolean),
    [state]
  );

  const openNewRm = () => {
    setEditingRm(null);
    setRmCode(`RM-${String(state.rawMaterials.length + 1).padStart(3, '0')}`);
    setRmName('');
    setRmCat(state.settings.materialCategories[0] || 'Clay & Soil');
    setRmUnit('TON');
    setRmOpening(0);
    setRmMin(20);
    setRmRate(800);
    setRmStatus('Active');
    setRmModal(true);
  };

  const openEditRm = (m: RawMaterial) => {
    setEditingRm(m);
    setRmCode(m.code);
    setRmName(m.name);
    setRmCat(m.category);
    setRmUnit(m.preferredUnit);
    setRmOpening(m.preferredUnit === 'TON' ? m.openingStockKg / 1000 : m.openingStockKg);
    setRmMin(m.preferredUnit === 'TON' ? m.minStockKg / 1000 : m.minStockKg);
    setRmRate(m.defaultRatePerTon);
    setRmStatus(m.status);
    setRmModal(true);
  };

  const saveRm = (e: React.FormEvent) => {
    e.preventDefault();
    const openingStockKg = toKg(rmOpening, rmUnit);
    const minStockKg = toKg(rmMin, rmUnit);
    if (editingRm) {
      updateRawMaterial(editingRm.id, {
        code: rmCode,
        name: rmName,
        category: rmCat,
        preferredUnit: rmUnit,
        openingStockKg,
        minStockKg,
        defaultRatePerTon: rmRate,
        status: rmStatus,
      });
    } else {
      addRawMaterial({
        code: rmCode,
        name: rmName,
        category: rmCat,
        preferredUnit: rmUnit,
        openingStockKg,
        minStockKg,
        defaultRatePerTon: rmRate,
        status: rmStatus,
      });
    }
    setRmModal(false);
  };

  const saveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjItemId || adjQty <= 0) return;
    const normalized = adjType === 'RawMaterial' ? toKg(adjQty, adjUnit) : Math.round(adjQty);
    const ok = addStockAdjustment({
      date: getTodayISO(),
      itemType: adjType,
      itemId: adjItemId,
      direction: adjDir,
      quantityNormalized: normalized,
      displayQty: adjQty,
      displayUnit: adjType === 'RawMaterial' ? adjUnit : 'PCS',
      remarks: adjRemarks || 'Manual stock verification adjustment',
    });
    if (ok) setAdjModal(false);
  };

  const fmtKg = (kg: number) =>
    unitDisplay === 'TON'
      ? `${formatNumber(kg / 1000, 2)} TON`
      : `${formatNumber(kg, 0)} KG`;

  type RawRow = (typeof rawRows)[number];
  type ProdRow = (typeof productRows)[number];

  const rawCols: Column<RawRow>[] = [
    {
      key: 'code',
      header: 'Material Code',
      sortValue: (r) => r.material.code,
      render: (r) => <span className="font-mono text-xs font-semibold text-slate-600">{r.material.code}</span>,
    },
    {
      key: 'name',
      header: 'Raw Material Name',
      sortValue: (r) => r.material.name,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.material.name}</p>
          <p className="text-xs text-slate-500">{r.material.category}</p>
        </div>
      ),
    },
    { key: 'open', header: 'Opening Stock', align: 'right', sortValue: (r) => r.openingStockKg, render: (r) => fmtKg(r.openingStockKg) },
    { key: 'inw', header: 'Total Inward', align: 'right', sortValue: (r) => r.totalInwardKg, render: (r) => <span className="text-emerald-700 font-semibold">+{fmtKg(r.totalInwardKg)}</span> },
    { key: 'cons', header: 'Total Consumed', align: 'right', sortValue: (r) => r.totalConsumedKg, render: (r) => <span className="text-amber-700 font-semibold">-{fmtKg(r.totalConsumedKg)}</span> },
    {
      key: 'avail',
      header: 'Available Stock',
      align: 'right',
      sortValue: (r) => r.availableStockKg,
      render: (r) => (
        <div className="text-right">
          <p className="font-extrabold text-slate-900">{fmtKg(r.availableStockKg)}</p>
          <p className="text-[10px] text-slate-400">({formatNumber(r.availableStockKg)} KG)</p>
        </div>
      ),
    },
    { key: 'min', header: 'Min Stock', align: 'right', sortValue: (r) => r.material.minStockKg, render: (r) => fmtKg(r.material.minStockKg) },
    { key: 'status', header: 'Stock Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => openEditRm(r.material)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Raw Material',
                message: `Delete ${r.material.name}? Materials with inward or production records cannot be deleted.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteRawMaterial(r.material.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const prodCols: Column<ProdRow>[] = [
    { key: 'code', header: 'Code', sortValue: (r) => r.product.code, render: (r) => <span className="font-mono text-xs font-semibold text-slate-600">{r.product.code}</span> },
    {
      key: 'name',
      header: 'Brick Product',
      sortValue: (r) => r.product.name,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.product.name}</p>
          <p className="text-xs text-slate-500">{r.product.category}</p>
        </div>
      ),
    },
    { key: 'open', header: 'Opening', align: 'right', sortValue: (r) => r.openingStock, render: (r) => formatNumber(r.openingStock) },
    { key: 'prod', header: 'Net Good Prod.', align: 'right', sortValue: (r) => r.totalProducedGood, render: (r) => <span className="text-emerald-700 font-semibold">+{formatNumber(r.totalProducedGood)}</span> },
    { key: 'disp', header: 'Dispatched', align: 'right', sortValue: (r) => r.totalDispatched, render: (r) => <span className="text-blue-700 font-semibold">-{formatNumber(r.totalDispatched)}</span> },
    { key: 'avail', header: 'Available Stock', align: 'right', sortValue: (r) => r.availableStock, render: (r) => <span className="font-extrabold text-slate-900">{formatNumber(r.availableStock)} {r.product.unit}</span> },
    { key: 'min', header: 'Min Stock', align: 'right', sortValue: (r) => r.product.minStock, render: (r) => formatNumber(r.product.minStock) },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Boxes className="w-6 h-6 text-blue-600" />
            All Inventory
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live stock normalized in KG (1 TON = 1,000 KG) for raw materials and PCS for finished bricks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setAdjType(tab === 'raw' ? 'RawMaterial' : 'Product');
              setAdjItemId(tab === 'raw' ? state.rawMaterials[0]?.id || '' : state.products[0]?.id || '');
              setAdjDir('Add');
              setAdjQty(0);
              setAdjUnit('KG');
              setAdjRemarks('');
              setAdjModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Stock Adjustment
          </button>
          <button
            onClick={() => navigate('/inventory/inward?new=1')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Raw Material Inward
          </button>
          <button
            onClick={openNewRm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Add Raw Material
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Raw Stock</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">
            {formatWeight(rawRows.reduce((s, r) => s + r.availableStockKg, 0))}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Low Stock Materials</p>
          <p className="text-xl font-extrabold text-amber-600 mt-1">
            {rawRows.filter((r) => r.status !== 'Adequate').length}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Available Finished Bricks</p>
          <p className="text-xl font-extrabold text-blue-700 mt-1">
            {formatNumber(productRows.reduce((s, p) => s + p.availableStock, 0))} PCS
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-500 uppercase">Low Stock Products</p>
          <p className="text-xl font-extrabold text-rose-600 mt-1">
            {productRows.filter((p) => p.status !== 'Adequate').length}
          </p>
        </div>
      </div>

      {/* Tab Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-white border border-slate-200">
          <button
            onClick={() => setTab('raw')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
              tab === 'raw' ? 'bg-[#111827] text-white' : 'text-slate-600'
            }`}
          >
            Raw Materials ({rawRows.length})
          </button>
          <button
            onClick={() => setTab('finished')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
              tab === 'finished' ? 'bg-[#111827] text-white' : 'text-slate-600'
            }`}
          >
            Finished Brick Products ({productRows.length})
          </button>
        </div>

        {tab === 'raw' && (
          <div className="inline-flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
            <span className="text-slate-500 font-medium">Display Weight In:</span>
            <button
              onClick={() => setUnitDisplay('TON')}
              className={`px-2 py-0.5 rounded-lg font-bold ${unitDisplay === 'TON' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
            >
              TON
            </button>
            <button
              onClick={() => setUnitDisplay('KG')}
              className={`px-2 py-0.5 rounded-lg font-bold ${unitDisplay === 'KG' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
            >
              KG
            </button>
          </div>
        )}
      </div>

      {tab === 'raw' ? (
        <DataTable
          data={rawRows}
          columns={rawCols}
          keyField={(r) => r.material.id}
          searchPlaceholder="Search raw material name or code..."
          searchFilter={(r, q) =>
            r.material.name.toLowerCase().includes(q) ||
            r.material.code.toLowerCase().includes(q) ||
            r.material.category.toLowerCase().includes(q)
          }
        />
      ) : (
        <DataTable
          data={productRows}
          columns={prodCols}
          keyField={(r) => r.product.id}
          searchPlaceholder="Search brick product..."
          searchFilter={(r, q) =>
            r.product.name.toLowerCase().includes(q) || r.product.code.toLowerCase().includes(q)
          }
        />
      )}

      {/* Raw Material Modal */}
      <Modal
        open={rmModal}
        onClose={() => setRmModal(false)}
        title={editingRm ? 'Edit Raw Material' : 'Add Raw Material'}
        maxWidth="lg"
      >
        <form onSubmit={saveRm} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Material Code *</label>
              <input required value={rmCode} onChange={(e) => setRmCode(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Material Name *</label>
              <input required value={rmName} onChange={(e) => setRmName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
              <select value={rmCat} onChange={(e) => setRmCat(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                {state.settings.materialCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Preferred Input Unit</label>
              <select value={rmUnit} onChange={(e) => setRmUnit(e.target.value as WeightUnit)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="TON">TON (1 TON = 1000 KG)</option>
                <option value="KG">KG</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Opening Stock ({rmUnit})</label>
              <input type="number" min={0} step="0.01" value={rmOpening} onChange={(e) => setRmOpening(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Minimum Stock Alert ({rmUnit})</label>
              <input type="number" min={0} step="0.01" value={rmMin} onChange={(e) => setRmMin(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default Rate (INR / TON)</label>
              <input type="number" min={0} value={rmRate} onChange={(e) => setRmRate(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <select value={rmStatus} onChange={(e) => setRmStatus(e.target.value as StatusType)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setRmModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl">Save Material</button>
          </div>
        </form>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal open={adjModal} onClose={() => setAdjModal(false)} title="Record Stock Adjustment" maxWidth="md">
        <form onSubmit={saveAdjustment} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Item Category</label>
              <select
                value={adjType}
                onChange={(e) => {
                  const t = e.target.value as 'RawMaterial' | 'Product';
                  setAdjType(t);
                  setAdjItemId(t === 'RawMaterial' ? state.rawMaterials[0]?.id || '' : state.products[0]?.id || '');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="RawMaterial">Raw Material</option>
                <option value="Product">Finished Product</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Direction</label>
              <select value={adjDir} onChange={(e) => setAdjDir(e.target.value as 'Add' | 'Deduct')} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="Add">Add (+)</option>
                <option value="Deduct">Deduct (-)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Select Item *</label>
            <select value={adjItemId} onChange={(e) => setAdjItemId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
              {adjType === 'RawMaterial'
                ? state.rawMaterials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)
                : state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity *</label>
              <input type="number" required min={0.01} step="0.01" value={adjQty || ''} onChange={(e) => setAdjQty(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            {adjType === 'RawMaterial' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Unit</label>
                <select value={adjUnit} onChange={(e) => setAdjUnit(e.target.value as WeightUnit)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                  <option value="KG">KG</option>
                  <option value="TON">TON</option>
                </select>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reason / Remarks *</label>
            <input required value={adjRemarks} onChange={(e) => setAdjRemarks(e.target.value)} placeholder="e.g. Physical yard count reconciliation" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setAdjModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl">Apply Adjustment</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
