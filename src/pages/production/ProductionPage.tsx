import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Factory, Plus, Pencil, Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { ProductionTransaction } from '../../types/erp';
import { formatDate, formatNumber, getTodayISO } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { useFormKeyboardNav } from '../../hooks/useFormKeyboardNav';

export const ProductionPage: React.FC = () => {
  const { state, addProduct, createProduction, updateProduction, deleteProduction, requestConfirm } = useERP();
  const [searchParams, setSearchParams] = useSearchParams();
  useFormKeyboardNav();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductionTransaction | null>(null);

  const [quickProdOpen, setQuickProdOpen] = useState(false);
  const [quickProdName, setQuickProdName] = useState('');
  const [quickProdCat, setQuickProdCat] = useState('Flyash Bricks');
  const [quickProdUnit, setQuickProdUnit] = useState('Bricks');
  const [quickProdRate, setQuickProdRate] = useState<number>(8);

  const [date, setDate] = useState(getTodayISO());
  const [batchNumber, setBatchNumber] = useState(
    `KILN-${new Date().toISOString().slice(5, 7)}-${state.productionTransactions.length + 1}`
  );
  const [productId, setProductId] = useState(state.products[0]?.id || '');
  const [totalManufactured, setTotalManufactured] = useState<number>(0);
  const [perfectlyReadyBricks, setPerfectlyReadyBricks] = useState<number>(0);
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    const n = searchParams.get('new');
    if (n === '1' || n === 'batch' || n === 'true') {
      resetForm();
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams]);

  const damagedBricks = Math.max(0, (Number(totalManufactured) || 0) - (Number(perfectlyReadyBricks) || 0));
  const selectedProduct = state.products.find((p) => p.id === productId);

  const resetForm = () => {
    setEditing(null);
    setDate(getTodayISO());
    setBatchNumber(`BATCH-${String(state.productionTransactions.length + 1).padStart(3, '0')}`);
    setProductId(state.products[0]?.id || '');
    setTotalManufactured(0);
    setPerfectlyReadyBricks(0);
    setRemarks('');
  };

  const openEdit = (p: ProductionTransaction) => {
    setEditing(p);
    setDate(p.date);
    setBatchNumber(p.batchNumber);
    setProductId(p.productId);
    setTotalManufactured(p.totalManufactured);
    setPerfectlyReadyBricks(p.netGoodBricks);
    setRemarks(p.remarks || '');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(totalManufactured) || 0;
    const ready = Number(perfectlyReadyBricks) || 0;
    const payload = {
      date,
      batchNumber: batchNumber.trim(),
      productId,
      totalManufactured: total,
      damagedRejected: total - ready,
      remarks: remarks.trim() || undefined,
    };
    const ok = editing ? updateProduction(editing.id, payload) : createProduction(payload);
    if (ok) {
      setModalOpen(false);
      resetForm();
    }
  };

  const rows = useMemo(() => {
    return state.productionTransactions.map((p) => {
      const prod = state.products.find((pr) => pr.id === p.productId);
      const efficiency = p.totalManufactured > 0 ? (p.netGoodBricks / p.totalManufactured) * 100 : 0;
      return {
        p,
        productName: prod?.name || 'Unknown',
        productUnit: prod?.unit || 'PCS',
        efficiency,
      };
    });
  }, [state]);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    {
      key: 'num',
      header: 'Production No.',
      sortValue: (r) => r.p.productionNumber,
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-bold text-slate-900">{r.p.productionNumber}</p>
          <p className="text-[11px] text-blue-600 font-semibold">Batch: {r.p.batchNumber}</p>
        </div>
      ),
    },
    { key: 'date', header: 'Date', sortValue: (r) => r.p.date, render: (r) => formatDate(r.p.date) },
    {
      key: 'prod',
      header: 'Finished Product',
      sortValue: (r) => r.productName,
      render: (r) => <span className="font-semibold text-slate-900">{r.productName}</span>,
    },
    {
      key: 'mfg',
      header: 'Manufactured',
      align: 'right',
      sortValue: (r) => r.p.totalManufactured,
      render: (r) => `${formatNumber(r.p.totalManufactured)} ${r.productUnit}`,
    },
    {
      key: 'dmg',
      header: 'Damaged',
      align: 'right',
      sortValue: (r) => r.p.damagedRejected,
      render: (r) => <span className="text-rose-600">{formatNumber(r.p.damagedRejected)}</span>,
    },
    {
      key: 'good',
      header: 'Perfectly Ready',
      align: 'right',
      sortValue: (r) => r.p.netGoodBricks,
      render: (r) => (
        <span className="font-extrabold text-emerald-700">
          +{formatNumber(r.p.netGoodBricks)} {r.productUnit}
        </span>
      ),
    },
    {
      key: 'eff',
      header: 'Quality %',
      align: 'right',
      sortValue: (r) => r.efficiency,
      render: (r) => <span className="text-xs font-semibold text-slate-700">{r.efficiency.toFixed(1)}%</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => openEdit(r.p)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Production Entry',
                message: `Delete ${r.p.productionNumber}? Produced stock will be deducted from finished inventory.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteProduction(r.p.id),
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

  const FormFields = (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Production Date *</label>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Batch Number *</label>
          <input
            required
            value={batchNumber}
            onChange={(e) => setBatchNumber(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-slate-600">Finished Product *</label>
            <button
              type="button"
              onClick={() => setQuickProdOpen((v) => !v)}
              className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
            >
              {quickProdOpen ? 'Close Quick Add' : '+ Add Product'}
            </button>
          </div>
          <select
            required
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
          >
            <option value="">-- Select Product --</option>
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.unit})
              </option>
            ))}
          </select>
        </div>
      </div>

      {quickProdOpen && (
        <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-blue-900">+ Quick Add New Finished Product</p>
            <button
              type="button"
              onClick={() => setQuickProdOpen(false)}
              className="text-xs text-slate-400 hover:text-slate-600 font-bold"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              value={quickProdName}
              onChange={(e) => setQuickProdName(e.target.value)}
              placeholder="Product Name (e.g. Flyash Brick 9x4x3)"
              className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-blue-200 rounded-xl font-medium"
              autoFocus
            />
            <select
              value={quickProdCat}
              onChange={(e) => setQuickProdCat(e.target.value)}
              className="px-2.5 py-2 text-xs bg-white border border-blue-200 rounded-xl"
            >
              {(state.settings.productCategories || ['Flyash Bricks', 'Paver Blocks', 'Solid Blocks', 'Other']).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="flex gap-1.5">
              <select
                value={quickProdUnit}
                onChange={(e) => setQuickProdUnit(e.target.value)}
                className="w-24 px-2 py-2 text-xs bg-white border border-blue-200 rounded-xl"
              >
                {(state.settings.productUnits || ['Bricks', 'PCS', 'TON', 'NOS', 'KG']).map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!quickProdName.trim()) return;
                  const code = `BRK-${String(state.products.length + 1).padStart(3, '0')}`;
                  const rUnit = (quickProdUnit === 'Bricks' ? 'Per Brick' : quickProdUnit === 'TON' ? 'Per TON' : quickProdUnit === 'KG' ? 'Per KG' : 'Per NOS');
                  const created = addProduct({
                    code,
                    name: quickProdName.trim(),
                    category: quickProdCat,
                    unit: quickProdUnit,
                    openingStock: 0,
                    minStock: 0,
                    defaultSellingRate: Number(quickProdRate) || 8,
                    defaultRateUnit: rUnit as any,
                    status: 'Active',
                  });
                  setProductId(created.id);
                  setQuickProdName('');
                  setQuickProdOpen(false);
                }}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl whitespace-nowrap"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Total Manufactured *</label>
          <input
            type="number"
            required
            min={1}
            value={totalManufactured}
            onChange={(e) => setTotalManufactured(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-bold"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Perfectly Ready Bricks *</label>
          <input
            type="number"
            required
            min={0}
            max={totalManufactured || undefined}
            value={perfectlyReadyBricks}
            onChange={(e) => setPerfectlyReadyBricks(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-bold text-emerald-700"
          />
        </div>
        <div className="p-2.5 rounded-xl bg-[#00254f] text-white">
          <p className="text-[10px] uppercase text-slate-400">Damage Bricks (Auto)</p>
          <p className="text-lg font-extrabold text-rose-400 tabular-nums">
            {formatNumber(damagedBricks)} {selectedProduct?.unit || 'PCS'}
          </p>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
          <input
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Kiln / press notes"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setModalOpen(false)}
          className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-xl font-medium transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors"
        >
          {editing ? 'Update Production Batch' : 'Record Production Batch'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Factory className="w-6 h-6 text-blue-600" />
            Production History
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Audit log of manufactured brick batches, good bricks yield & damage records. Adds Net Good Bricks directly to inventory.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-all shadow-sm"
        >
          <Plus className="w-4 h-4" /> + Add Production Batch
        </button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.p.id}
        dateAccessor={(r) => r.p.date}
        searchPlaceholder="Search production no, batch, product..."
        searchFilter={(r, q) =>
          r.p.productionNumber.toLowerCase().includes(q) ||
          r.p.batchNumber.toLowerCase().includes(q) ||
          r.productName.toLowerCase().includes(q)
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Production (${editing.productionNumber})` : 'Record New Production Batch'}
        subtitle="Manual brick production counts. Adds Net Good Bricks directly to finished product inventory."
        maxWidth="4xl"
      >
        <div className="p-6">
          {FormFields}
        </div>
      </Modal>
    </div>
  );
};
