import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Truck, Plus, Pencil, Trash2, Eye } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getVehicleStats } from '../../utils/calculations';
import { formatINR, formatNumber, formatWeight } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { Vehicle, VehicleType } from '../../types/erp';

export const VehiclesPage: React.FC = () => {
  const { state, addVehicle, updateVehicle, deleteVehicle, requestConfirm } = useERP();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [vehicleName, setVehicleName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [owner, setOwner] = useState('');
  const [type, setType] = useState<VehicleType>('Own');
  const [purchaseCost, setPurchaseCost] = useState(0);
  const [additionalCost, setAdditionalCost] = useState(0);
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState<Vehicle['status']>('Active');

  const openNew = () => {
    setEditing(null);
    setVehicleName('');
    setVehicleNumber('');
    setOwner(state.settings.businessName);
    setType('Own');
    setPurchaseCost(0);
    setAdditionalCost(0);
    setRemarks('');
    setStatus('Active');
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setVehicleName(v.vehicleName);
    setVehicleNumber(v.vehicleNumber);
    setOwner(v.owner);
    setType(v.type);
    setPurchaseCost(v.purchaseCost);
    setAdditionalCost(v.additionalCost);
    setRemarks(v.remarks || '');
    setStatus(v.status);
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openNew();
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleName.trim() || !vehicleNumber.trim()) return;
    if (editing) {
      updateVehicle(editing.id, {
        vehicleName: vehicleName.trim(),
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        owner: owner.trim(),
        type,
        purchaseCost: Number(purchaseCost) || 0,
        additionalCost: Number(additionalCost) || 0,
        remarks: remarks.trim() || undefined,
        status,
      });
    } else {
      addVehicle({
        vehicleName: vehicleName.trim(),
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        owner: owner.trim(),
        type,
        purchaseCost: Number(purchaseCost) || 0,
        additionalCost: Number(additionalCost) || 0,
        remarks: remarks.trim() || undefined,
        status,
      });
    }
    setModalOpen(false);
  };

  const rows = useMemo(
    () => state.vehicles.map((v) => getVehicleStats(state, v.id)!).filter(Boolean),
    [state]
  );

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: 'code', header: 'ID', sortValue: (r) => r.vehicle.vehicleCode, render: (r) => <span className="font-mono text-xs font-semibold text-slate-600">{r.vehicle.vehicleCode}</span> },
    {
      key: 'name',
      header: 'Vehicle & Number',
      sortValue: (r) => r.vehicle.vehicleNumber,
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.vehicle.vehicleNumber}</p>
          <p className="text-xs text-slate-500">{r.vehicle.vehicleName} • {r.vehicle.owner}</p>
        </div>
      ),
    },
    { key: 'type', header: 'Type', sortValue: (r) => r.vehicle.type, render: (r) => <StatusBadge status={r.vehicle.type} /> },
    {
      key: 'trips',
      header: 'Trips (In / Out)',
      align: 'center',
      sortValue: (r) => r.totalTrips,
      render: (r) => (
        <span className="font-semibold text-slate-800">
          {r.totalTrips} <span className="text-xs text-slate-400">({r.inwardTrips}/{r.outwardTrips})</span>
        </span>
      ),
    },
    {
      key: 'load',
      header: 'Material / Bricks Hauled',
      align: 'right',
      render: (r) => (
        <div className="text-xs">
          <p>{formatWeight(r.rawMaterialTransportedKg)}</p>
          <p className="text-slate-500">{formatNumber(r.bricksTransported)} Bricks</p>
        </div>
      ),
    },
    { key: 'exp', header: 'Total Expenses', align: 'right', sortValue: (r) => r.totalExpenses, render: (r) => <span className="font-semibold text-rose-600">{formatINR(r.totalExpenses)}</span> },
    { key: 'cost', header: 'Total Vehicle Cost', align: 'right', sortValue: (r) => r.totalVehicleCost, render: (r) => <span className="font-bold text-slate-900">{formatINR(r.totalVehicleCost)}</span> },
    { key: 'status', header: 'Status', sortValue: (r) => r.vehicle.status, render: (r) => <StatusBadge status={r.vehicle.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => navigate(`/vehicles/ledger?id=${r.vehicle.id}`)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50" title="Vehicle Ledger">
            <Eye className="w-4 h-4" />
          </button>
          <button onClick={() => openEdit(r.vehicle)} className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Vehicle',
                message: `Delete ${r.vehicle.vehicleNumber}? Vehicles with linked trips or expenses cannot be removed.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteVehicle(r.vehicle.id),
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
            <Truck className="w-6 h-6 text-blue-600" />
            Vehicle Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Own & hired fleet with automatic trip tracking from Inward & Outward entries. Click any vehicle for its ledger.
          </p>
        </div>
        <button onClick={openNew} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
          <Plus className="w-4 h-4" /> Add Vehicle
        </button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyField={(r) => r.vehicle.id}
        onRowClick={(r) => navigate(`/vehicles/ledger?id=${r.vehicle.id}`)}
        searchPlaceholder="Search vehicle number, name, owner..."
        searchFilter={(r, q) =>
          r.vehicle.vehicleNumber.toLowerCase().includes(q) ||
          r.vehicle.vehicleName.toLowerCase().includes(q) ||
          r.vehicle.owner.toLowerCase().includes(q)
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Vehicle' : 'Add Vehicle'} maxWidth="lg">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Name *</label>
              <input required value={vehicleName} onChange={(e) => setVehicleName(e.target.value)} placeholder="e.g. Tata Prima Hyva" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Number *</label>
              <input required value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())} placeholder="GJ-16-AV-4821" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Type</label>
              <select value={type} onChange={(e) => setType(e.target.value as VehicleType)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="Own">Own</option>
                <option value="Hired">Hired</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Owner Name</label>
              <input value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Purchase / Initial Cost (INR)</label>
              <input type="number" min={0} value={purchaseCost} onChange={(e) => setPurchaseCost(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Additional Capital Cost (INR)</label>
              <input type="number" min={0} value={additionalCost} onChange={(e) => setAdditionalCost(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as Vehicle['status'])} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="Active">Active</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
              <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl">Save Vehicle</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
