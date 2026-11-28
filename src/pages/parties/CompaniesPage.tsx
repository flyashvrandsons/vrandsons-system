import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Building2, Plus, Pencil, Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Company, StatusType } from '../../types/erp';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';

export const CompaniesPage: React.FC = () => {
  const { state, addCompany, updateCompany, deleteCompany, requestConfirm } = useERP();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [name, setName] = useState('');
  const [gstin, setGstin] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Gujarat');
  const [pinCode, setPinCode] = useState('');
  const [status, setStatus] = useState<StatusType>('Active');

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openNew();
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setGstin('');
    setPhone('');
    setEmail('');
    setAddress('');
    setCity('');
    setStateName('Gujarat');
    setPinCode('');
    setStatus('Active');
    setModalOpen(true);
  };

  const openEdit = (c: Company) => {
    setEditing(c);
    setName(c.name);
    setGstin(c.gstin || '');
    setPhone(c.phone || '');
    setEmail(c.email || '');
    setAddress(c.address || '');
    setCity(c.city);
    setStateName(c.state);
    setPinCode(c.pinCode || '');
    setStatus(c.status);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      updateCompany(editing.id, {
        name: name.trim(),
        gstin: gstin.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim() || undefined,
        status,
      });
    } else {
      addCompany({
        name: name.trim(),
        gstin: gstin.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim() || undefined,
        status,
      });
    }
    setModalOpen(false);
  };

  const columns: Column<Company>[] = [
    {
      key: 'code',
      header: 'Code',
      sortValue: (c) => c.companyCode,
      render: (c) => <span className="font-mono text-xs font-semibold text-slate-600">{c.companyCode}</span>,
    },
    {
      key: 'name',
      header: 'Company Name',
      sortValue: (c) => c.name,
      render: (c) => (
        <div>
          <p className="font-semibold text-slate-900">{c.name}</p>
          {c.isSampleData && (
            <span className="text-[10px] font-bold uppercase text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
              SAMPLE DATA
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'gstin',
      header: 'GSTIN',
      sortValue: (c) => c.gstin || '',
      render: (c) => <span className="font-mono text-xs text-slate-600">{c.gstin || '—'}</span>,
    },
    {
      key: 'location',
      header: 'City / State',
      sortValue: (c) => c.city,
      render: (c) => `${c.city}, ${c.state}`,
    },
    {
      key: 'parties',
      header: 'Associated Parties',
      align: 'center',
      sortValue: (c) => state.parties.filter((p) => p.companyId === c.id).length,
      render: (c) => {
        const linked = state.parties.filter((p) => p.companyId === c.id);
        return (
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (linked.length === 1) navigate(`/parties/${linked[0].id}`);
              else navigate('/parties');
            }}
            className="px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-blue-100 text-xs font-semibold text-slate-700"
          >
            {linked.length} {linked.length === 1 ? 'Party' : 'Parties'}
          </button>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (c) => c.status,
      render: (c) => <StatusBadge status={c.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => openEdit(c)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
            title="Edit"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              requestConfirm({
                title: 'Delete Company',
                message: `Delete ${c.name}? Companies with linked parties cannot be removed.`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => deleteCompany(c.id),
              })
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            title="Delete"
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
            <Building2 className="w-6 h-6 text-blue-600" />
            Companies
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Reusable company records that can be linked across multiple customers and suppliers.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Add Company
        </button>
      </div>

      <DataTable
        data={state.companies}
        columns={columns}
        keyField={(c) => c.id}
        dateAccessor={(c) => c.createdAt}
        searchPlaceholder="Search company name, GSTIN, city..."
        searchFilter={(c, q) =>
          c.name.toLowerCase().includes(q) ||
          (c.gstin || '').toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Company' : 'Add Company'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN</label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Registered Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">City *</label>
              <input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">State *</label>
              <input
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl">
              {editing ? 'Update Company' : 'Save Company'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
