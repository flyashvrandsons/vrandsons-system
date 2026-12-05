import React, { useMemo, useState } from 'react';
import { Package, Plus, Pencil, Trash2, History } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getProductStock, getStockMovementHistory } from '../../utils/calculations';
import { formatDate, formatINR, formatNumber } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { Product, SalesRateUnit, StatusType } from '../../types/erp';

export const ProductsPage: React.FC = () => {
  const { state, addProduct, updateProduct, deleteProduct, addItemUnit, requestConfirm } = useERP();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [quickUnitOpen, setQuickUnitOpen] = useState(false);
  const [quickUnitName, setQuickUnitName] = useState('');

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Flyash Bricks');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('TON');
  const [openingStock, setOpeningStock] = useState(0);
  const [defaultRate, setDefaultRate] = useState(0);
  const [rateUnit, setRateUnit] = useState<SalesRateUnit>('Per Unit');
  const [status, setStatus] = useState<StatusType>('Active');

  const rows = useMemo(
    () => state.products.map((p) => getProductStock(state, p.id)!).filter(Boolean),
    [state]
  );

  const productMovements = useMemo(() => {
    if (!historyProduct) return [];
    return getStockMovementHistory(state).filter(
      (m) => m.itemId === historyProduct.id
    );
  }, [state, historyProduct]);

  const openNew = () => {
    setEditing(null);
    setCode(`ITM-${String(state.products.length + 1).padStart(3, '0')}`);
    setName('');
    setCategory(state.settings.productCategories[0] || 'Flyash Bricks');
    setDescription('');
    setUnit('TON');
    setOpeningStock(0);
    setDefaultRate(0);
    setRateUnit('Per Unit');
    setStatus('Active');
    setQuickUnitOpen(false);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setCode(p.code);
    setName(p.name);
    setCategory(p.category);
    setDescription(p.description || '');
    setUnit(p.unit);
    setOpeningStock(p.openingStock);
    setDefaultRate(p.defaultSellingRate);
    setRateUnit(p.defaultRateUnit);
    setStatus(p.status);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      updateProduct(editing.id, {
        code,
        name: name.trim(),
        category,
        description,
        unit,
        openingStock,
        defaultSellingRate: defaultRate,
        defaultRateUnit: rateUnit,
        status,
      });
    } else {
      addProduct({
        code,
        name: name.trim(),
        category,
        description,
        unit,
        openingStock,
        minStock: 0,
        defaultSellingRate: defaultRate,
        defaultRateUnit: rateUnit,
        status,
      });
    }
    setModalOpen(false);
  };

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: 'code', header: 'Item Code', sortValue: (r) => r.product.code, render: (r) => <span className="font-mono text-xs font-semibold text-slate-600">{r.product.code}</span> },
    {
      key: 'name',
      header: 'Item Name',
      sortValue: (r) => r.product.name,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.product.name}</p>
          <p className="text-xs text-slate-500">{r.product.category}{r.product.description ? ` • ${r.product.description}` : ''}</p>
        </div>
      ),
    },
    {
      key: 'rate',
      header: 'Default Rate',
      align: 'right',
      sortValue: (r) => r.product.defaultSellingRate,
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-800">{formatINR(r.product.defaultSellingRate)}</p>
          <p className="text-[10px] text-slate-500">{r.product.defaultRateUnit}</p>
        </div>
      ),
    },
    { key: 'open', header: 'Opening', align: 'right', sortValue: (r) => r.openingStock, render: (r) => formatNumber(r.openingStock, 2) },
    { key: 'inward', header: 'Inward (Self)', align: 'right', sortValue: (r) => r.totalInwardToSelf, render: (r) => <span className="text-[#00254f] font-semibold">+{formatNumber(r.totalInwardToSelf, 2)}</span> },
    { key: 'prod', header: 'Produced', align: 'right', sortValue: (r) => r.totalProducedGood, render: (r) => <span className="text-emerald-700 font-semibold">+{formatNumber(r.totalProducedGood, 2)}</span> },
    { key: 'disp', header: 'Dispatched', align: 'right', sortValue: (r) => r.totalDispatched, render: (r) => <span className="text-blue-700 font-semibold">-{formatNumber(r.totalDispatched, 2)}</span> },
    { key: 'avail', header: 'Available Stock', align: 'right', sortValue: (r) => r.availableStock, render: (r) => <span className="font-extrabold text-slate-900">{formatNumber(r.availableStock, 2)} {r.product.unit}</span> },
    { key: 'status', header: 'Stock Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => setHistoryProduct(r.product)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
            title="Item Movement History"
          >
            <History className="w-4 h-4" />
          </button>
          <button onClick={() => openEdit(r.product)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Item',
                message: `Delete ${r.product.name}?`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteProduct(r.product.id),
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Package className="w-6 h-6 text-[#fe7702]" />
            Items Master
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Unified Items list (Materials &amp; Bricks). Opening + Inward (to Self) + Production - Dispatched (from Self) = Available Stock.
          </p>
        </div>
        <button onClick={openNew} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00254f] hover:bg-[#001d3f] text-white text-sm font-semibold">
          <Plus className="w-4 h-4 text-[#fe7702]" /> Add Item
        </button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.product.id}
        searchPlaceholder="Search item name, code, category..."
        searchFilter={(r, q) =>
          r.product.name.toLowerCase().includes(q) ||
          r.product.code.toLowerCase().includes(q) ||
          r.product.category.toLowerCase().includes(q)
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Item' : 'Add New Item'} maxWidth="2xl">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Item Code *</label>
              <input required value={code} onChange={(e) => setCode(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Item Name *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Flyash, Cement, Ready Brick 9x4x3" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" autoFocus />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                {Array.from(new Set([...state.settings.productCategories, 'Raw Material', 'Unified Item'])).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Unit</label>
                <button type="button" onClick={() => setQuickUnitOpen((v) => !v)} className="text-[11px] font-bold text-blue-600 hover:text-blue-700">
                  {quickUnitOpen ? 'Close' : '+ Add Unit'}
                </button>
              </div>
              {quickUnitOpen && (
                <div className="flex gap-1.5 mb-1.5">
                  <input
                    value={quickUnitName}
                    onChange={(e) => setQuickUnitName(e.target.value.toUpperCase())}
                    placeholder="Unit e.g. BRASS"
                    className="flex-1 px-2 py-1 text-xs border border-blue-200 rounded-lg uppercase"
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
                    className="px-2.5 py-1 bg-[#00254f] text-white text-xs font-bold rounded-lg"
                  >
                    Add
                  </button>
                </div>
              )}
              <select value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                {Array.from(new Set(['KG', 'TON', 'NOS', 'PCS', 'Bricks', ...state.settings.productUnits])).map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Opening Stock</label>
              <input type="number" min={0} step="any" value={openingStock} onChange={(e) => setOpeningStock(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default Rate (INR)</label>
              <input type="number" min={0} step="0.01" value={defaultRate} onChange={(e) => setDefaultRate(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Rate Unit</label>
              <select value={rateUnit} onChange={(e) => setRateUnit(e.target.value as SalesRateUnit)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="Per Unit">Per Unit</option>
                <option value="Per TON">Per TON</option>
                <option value="Per KG">Per KG</option>
                <option value="Per NOS">Per NOS</option>
                <option value="Per Brick">Per Brick</option>
                <option value="Per 1000 Bricks">Per 1000 Bricks</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as StatusType)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-[#00254f] hover:bg-[#001d3f] rounded-xl">Save Item</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(historyProduct)}
        onClose={() => setHistoryProduct(null)}
        title={`Stock Movement History: ${historyProduct?.name || ''}`}
        maxWidth="4xl"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Reference</th>
                <th className="px-3 py-2">Movement</th>
                <th className="px-3 py-2 text-right">Prev</th>
                <th className="px-3 py-2 text-right">Added</th>
                <th className="px-3 py-2 text-right">Deducted</th>
                <th className="px-3 py-2 text-right">Current</th>
                <th className="px-3 py-2">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {productMovements.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2">{formatDate(m.date)}</td>
                  <td className="px-3 py-2 font-mono font-semibold">{m.referenceNumber}</td>
                  <td className="px-3 py-2">{m.movementType}</td>
                  <td className="px-3 py-2 text-right">{formatNumber(m.previousStock)}</td>
                  <td className="px-3 py-2 text-right text-emerald-700 font-semibold">{m.added ? `+${formatNumber(m.added)}` : '-'}</td>
                  <td className="px-3 py-2 text-right text-rose-600 font-semibold">{m.deducted ? `-${formatNumber(m.deducted)}` : '-'}</td>
                  <td className="px-3 py-2 text-right font-bold">{formatNumber(m.currentStock)}</td>
                  <td className="px-3 py-2 text-slate-500">{m.remarks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
};
