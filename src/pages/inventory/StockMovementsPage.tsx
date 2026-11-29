import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Eye } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getStockMovementHistory, StockMovementRow } from '../../utils/calculations';
import { formatDate, formatNumber } from '../../utils/format';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StockMovementDetailModal } from '../../components/inventory/StockMovementDetailModal';

export const StockMovementsPage: React.FC = () => {
  const { state } = useERP();
  const navigate = useNavigate();
  const [typeFilter, setTypeFilter] = useState('All');
  const [selectedMovement, setSelectedMovement] = useState<StockMovementRow | null>(null);

  const movements = useMemo(() => {
    const all = getStockMovementHistory(state);
    if (typeFilter === 'All') return all;
    return all.filter((m) => m.movementType === typeFilter);
  }, [state, typeFilter]);

  const columns: Column<StockMovementRow>[] = [
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    {
      key: 'ref',
      header: 'Reference No.',
      sortValue: (r) => r.referenceNumber,
      render: (r) => <span className="font-mono text-xs font-bold text-blue-700">{r.referenceNumber}</span>,
    },
    {
      key: 'type',
      header: 'Movement Type',
      sortValue: (r) => r.movementType,
      render: (r) => (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
          {r.movementType}
        </span>
      ),
    },
    { key: 'item', header: 'Item', sortValue: (r) => r.itemName, render: (r) => <span className="font-semibold text-slate-900">{r.itemName}</span> },
    { key: 'qty', header: 'Txn Qty', align: 'right', render: (r) => `${formatNumber(r.quantity, 2)} ${r.unit}` },
    {
      key: 'prev',
      header: 'Previous Stock',
      align: 'right',
      render: (r) => `${formatNumber(r.previousStock)} ${r.itemType === 'RawMaterial' ? 'KG' : 'PCS'}`,
    },
    {
      key: 'added',
      header: 'Added',
      align: 'right',
      render: (r) => (
        <span className="text-emerald-700 font-semibold">
          {r.added > 0 ? `+${formatNumber(r.added)} ${r.itemType === 'RawMaterial' ? 'KG' : 'PCS'}` : '—'}
        </span>
      ),
    },
    {
      key: 'deducted',
      header: 'Deducted',
      align: 'right',
      render: (r) => (
        <span className="text-rose-600 font-semibold">
          {r.deducted > 0 ? `-${formatNumber(r.deducted)} ${r.itemType === 'RawMaterial' ? 'KG' : 'PCS'}` : '—'}
        </span>
      ),
    },
    {
      key: 'curr',
      header: 'Current Stock',
      align: 'right',
      render: (r) => (
        <span className="font-bold text-slate-900">
          {formatNumber(r.currentStock)} {r.itemType === 'RawMaterial' ? 'KG' : 'PCS'}
        </span>
      ),
    },
    { key: 'remarks', header: 'Remarks', render: (r) => <span className="text-xs text-slate-500">{r.remarks}</span> },
    {
      key: 'actions',
      header: 'Action',
      align: 'center',
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedMovement(r);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-all border border-blue-200/80 shadow-2xs cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" /> View
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
          <ArrowLeftRight className="w-6 h-6 text-blue-600" />
          Stock Movement History
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Complete audit trail of inward receipts, production consumption, brick output, dispatches & adjustments. Click any row or &quot;View&quot; to inspect all recorded details.
        </p>
      </div>

      <DataTable
        data={movements}
        columns={columns}
        keyField={(r) => r.id}
        onRowClick={(r) => setSelectedMovement(r)}
        dateAccessor={(r) => r.date}
        searchPlaceholder="Search reference no., item, remarks..."
        searchFilter={(r, q) =>
          r.referenceNumber.toLowerCase().includes(q) ||
          r.itemName.toLowerCase().includes(q) ||
          r.remarks.toLowerCase().includes(q)
        }
        filters={
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
          >
            <option value="All">All Movement Types</option>
            <option value="Raw Material Inward">Raw Material Inward</option>
            <option value="Raw Material Consumption">Raw Material Consumption</option>
            <option value="Brick Production">Brick Production</option>
            <option value="Finished Product Outward">Finished Product Outward</option>
            <option value="Stock Adjustment">Stock Adjustment</option>
          </select>
        }
      />

      <StockMovementDetailModal
        open={Boolean(selectedMovement)}
        onClose={() => setSelectedMovement(null)}
        movement={selectedMovement}
      />
    </div>
  );
};
