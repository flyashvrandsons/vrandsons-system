import React, { useMemo, useState } from 'react';
import { Fuel, Plus, Pencil, Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { VehicleExpense, VehicleExpenseCategory } from '../../types/erp';
import { formatDate, formatINR, getTodayISO } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

const EXPENSE_CATEGORIES: VehicleExpenseCategory[] = ['Fuel', 'Maintenance', 'Repair', 'Insurance', 'Permit', 'Manage', 'Other'];

export const VehicleExpensesPage: React.FC = () => {
  const { state, addVehicleExpense, updateVehicleExpense, deleteVehicleExpense, requestConfirm } = useERP();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleExpense | null>(null);
  const [catFilter, setCatFilter] = useState('All');

  const [date, setDate] = useState(getTodayISO());
  const [vehicleId, setVehicleId] = useState(state.vehicles[0]?.id || '');
  const [category, setCategory] = useState<VehicleExpenseCategory>('Fuel');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [remarks, setRemarks] = useState('');

  const openNew = () => {
    setEditing(null);
    setDate(getTodayISO());
    setVehicleId(state.vehicles[0]?.id || '');
    setCategory('Fuel');
    setDescription('');
    setAmount(0);
    setRemarks('');
    setModalOpen(true);
  };

  const openEdit = (e: VehicleExpense) => {
    setEditing(e);
    setDate(e.date);
    setVehicleId(e.vehicleId);
    setCategory(e.category);
    setDescription(e.description);
    setAmount(e.amount);
    setRemarks(e.remarks || '');
    setModalOpen(true);
  };

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!vehicleId || amount <= 0) return;
    if (editing) {
      updateVehicleExpense(editing.id, {
        date,
        vehicleId,
        category,
        description: description.trim(),
        amount: Number(amount),
        remarks: remarks.trim() || undefined,
      });
    } else {
      addVehicleExpense({
        date,
        vehicleId,
        category,
        description: description.trim(),
        amount: Number(amount),
        remarks: remarks.trim() || undefined,
      });
    }
    setModalOpen(false);
  };

  const rows = useMemo(() => {
    return state.vehicleExpenses
      .filter((e) => (catFilter === 'All' ? true : e.category === catFilter))
      .map((e) => {
        const veh = state.vehicles.find((v) => v.id === e.vehicleId);
        return {
          e,
          vehicleNumber: veh?.vehicleNumber || 'Unknown',
          vehicleName: veh?.vehicleName || '',
        };
      })
      .sort((a, b) => b.e.date.localeCompare(a.e.date));
  }, [state, catFilter]);

  const totalExp = rows.reduce((s, r) => s + r.e.amount, 0);

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: 'date', header: 'Date', sortValue: (r) => r.e.date, render: (r) => formatDate(r.e.date) },
    {
      key: 'veh',
      header: 'Vehicle',
      sortValue: (r) => r.vehicleNumber,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.vehicleNumber}</p>
          <p className="text-xs text-slate-500">{r.vehicleName}</p>
        </div>
      ),
    },
    {
      key: 'cat',
      header: 'Category',
      sortValue: (r) => r.e.category,
      render: (r) => <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700">{r.e.category}</span>,
    },
    { key: 'desc', header: 'Description', render: (r) => <span className="text-xs font-medium">{r.e.description}</span> },
    { key: 'amt', header: 'Amount', align: 'right', sortValue: (r) => r.e.amount, render: (r) => <span className="font-bold text-rose-600">{formatINR(r.e.amount)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => openEdit(r.e)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Expense',
                message: `Delete ${r.e.category} expense of ${formatINR(r.e.amount)}?`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteVehicleExpense(r.e.id),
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
            <Fuel className="w-6 h-6 text-blue-600" />
            Vehicle Expenses
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track fuel, maintenance, repair, insurance, and permit expenses across vehicles. Total: <span className="font-bold text-rose-600">{formatINR(totalExp)}</span>
          </p>
        </div>
        <button onClick={openNew} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
          <Plus className="w-4 h-4" /> Add Vehicle Expense
        </button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.e.id}
        dateAccessor={(r) => r.e.date}
        searchPlaceholder="Search vehicle, description..."
        searchFilter={(r, q) =>
          r.vehicleNumber.toLowerCase().includes(q) ||
          r.e.description.toLowerCase().includes(q) ||
          r.e.category.toLowerCase().includes(q)
        }
        filters={
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl">
            <option value="All">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Vehicle Expense' : 'Record Vehicle Expense'} maxWidth="md">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as VehicleExpenseCategory)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle *</label>
            <select required value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
              {state.vehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.vehicleNumber} ({v.vehicleName})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description *</label>
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Diesel refill at Dahej pump" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (INR) *</label>
            <input type="number" required min={1} step="0.01" value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl font-bold" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
            <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl">Save Expense</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
