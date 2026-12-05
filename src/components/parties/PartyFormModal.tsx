import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Star, MapPin } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useERP } from '../../context/ERPContext';
import { Party, PartyType, StatusType } from '../../types/erp';

interface PartyFormModalProps {
  open: boolean;
  onClose: () => void;
  editingParty?: Party | null;
  defaultType?: PartyType;
  onCreated?: (party: Party) => void;
}

interface DraftAddress {
  existingId?: string;
  addressName: string;
  fullAddress: string;
  city: string;
  state: string;
  pinCode: string;
  contactPerson: string;
  contactNumber: string;
  isDefault: boolean;
}

export const PartyFormModal: React.FC<PartyFormModalProps> = ({
  open,
  onClose,
  editingParty,
  defaultType = 'Customer',
  onCreated,
}) => {
  const { state, addParty, updateParty, addCompany, addAddress, updateAddress, deleteAddress } = useERP();

  const [type, setType] = useState<PartyType>(defaultType);
  const [companyMode, setCompanyMode] = useState<'none' | 'existing' | 'new'>('none');
  const [companyId, setCompanyId] = useState<string>('');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [partyName, setPartyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobile, setMobile] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [email, setEmail] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Gujarat');
  const [pinCode, setPinCode] = useState('');
  const [isSelf, setIsSelf] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState<StatusType>('Active');
  const [addressesList, setAddressesList] = useState<DraftAddress[]>([]);
  const wasOpenRef = useRef(false);
  const prevEditIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      prevEditIdRef.current = undefined;
      return;
    }
    const editId = editingParty?.id;
    if (wasOpenRef.current && prevEditIdRef.current === editId) {
      return;
    }
    wasOpenRef.current = true;
    prevEditIdRef.current = editId;
    if (editingParty) {
      setType(editingParty.type);
      if (editingParty.companyId) {
        setCompanyMode('existing');
        setCompanyId(editingParty.companyId);
      } else {
        setCompanyMode('none');
        setCompanyId('');
      }
      setNewCompanyName('');
      setPartyName(editingParty.partyName);
      setContactPerson(editingParty.contactPerson);
      setMobile(editingParty.mobile);
      setAlternateMobile(editingParty.alternateMobile || '');
      setEmail(editingParty.email || '');
      setGstNumber(editingParty.gstNumber || '');
      setCity(editingParty.city);
      setStateName(editingParty.state);
      setPinCode(editingParty.pinCode);
      setIsSelf(Boolean(editingParty.isSelf));
      setRemarks(editingParty.remarks || '');
      setStatus(editingParty.status);

      const existingAddrs = state.partyAddresses.filter((a) => a.partyId === editingParty.id);
      if (existingAddrs.length > 0) {
        setAddressesList(
          existingAddrs.map((a) => ({
            existingId: a.id,
            addressName: a.addressName,
            fullAddress: a.fullAddress,
            city: a.city,
            state: a.state,
            pinCode: a.pinCode,
            contactPerson: a.contactPerson,
            contactNumber: a.contactNumber,
            isDefault: a.isDefault,
          }))
        );
      } else {
        setAddressesList([
          {
            addressName: 'Main Office / Site',
            fullAddress: '',
            city: editingParty.city,
            state: editingParty.state,
            pinCode: editingParty.pinCode,
            contactPerson: editingParty.contactPerson,
            contactNumber: editingParty.mobile,
            isDefault: true,
          },
        ]);
      }
    } else {
      setType(defaultType);
      setCompanyMode('none');
      setCompanyId(state.companies[0]?.id || '');
      setNewCompanyName('');
      setPartyName('');
      setContactPerson('');
      setMobile('');
      setAlternateMobile('');
      setEmail('');
      setGstNumber('');
      setCity('');
      setStateName('Gujarat');
      setPinCode('');
      setIsSelf(false);
      setRemarks('');
      setStatus('Active');
      setAddressesList([
        {
          addressName: 'Main Office / Site',
          fullAddress: '',
          city: '',
          state: 'Gujarat',
          pinCode: '',
          contactPerson: '',
          contactNumber: '',
          isDefault: true,
        },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingParty?.id, defaultType]);

  const addAnotherAddress = () => {
    setAddressesList((prev) => [
      ...prev,
      {
        addressName: `Site ${prev.length + 1}`,
        fullAddress: '',
        city: city,
        state: stateName || 'Gujarat',
        pinCode: pinCode,
        contactPerson: contactPerson || partyName,
        contactNumber: mobile,
        isDefault: prev.length === 0,
      },
    ]);
  };

  const updateDraftAddress = (idx: number, patch: Partial<DraftAddress>) => {
    setAddressesList((prev) =>
      prev.map((item, i) => {
        if (patch.isDefault) {
          return i === idx ? { ...item, ...patch, isDefault: true } : { ...item, isDefault: false };
        }
        return i === idx ? { ...item, ...patch } : item;
      })
    );
  };

  const removeDraftAddress = (idx: number) => {
    setAddressesList((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some((a) => a.isDefault)) {
        next[0] = { ...next[0], isDefault: true };
      }
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim() || !mobile.trim()) return;

    let resolvedCompanyId: string | null = null;
    if (companyMode === 'existing' && companyId) {
      resolvedCompanyId = companyId;
    } else if (companyMode === 'new' && newCompanyName.trim()) {
      const created = addCompany({
        name: newCompanyName.trim(),
        gstin: gstNumber.trim() || undefined,
        city: city.trim() || 'Bharuch',
        state: stateName.trim() || 'Gujarat',
        pinCode: pinCode.trim() || undefined,
        status: 'Active',
      });
      resolvedCompanyId = created.id;
    }

    const validDrafts = addressesList.filter((a) => a.fullAddress.trim().length > 0);
    // Ensure exactly one default if any valid addresses exist
    if (validDrafts.length > 0 && !validDrafts.some((a) => a.isDefault)) {
      validDrafts[0].isDefault = true;
    }

    if (editingParty) {
      updateParty(editingParty.id, {
        type,
        companyId: resolvedCompanyId,
        partyName: partyName.trim(),
        contactPerson: contactPerson.trim() || partyName.trim(),
        mobile: mobile.trim(),
        alternateMobile: alternateMobile.trim() || undefined,
        email: email.trim() || undefined,
        gstNumber: gstNumber.trim() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
        isSelf,
        remarks: remarks.trim() || undefined,
        status,
      });

      const oldAddrs = state.partyAddresses.filter((a) => a.partyId === editingParty.id);
      const keptIds = new Set(validDrafts.map((d) => d.existingId).filter(Boolean) as string[]);
      for (const old of oldAddrs) {
        if (!keptIds.has(old.id)) {
          deleteAddress(old.id);
        }
      }
      for (const d of validDrafts) {
        const addrPayload = {
          addressName: d.addressName.trim() || 'Site Address',
          fullAddress: d.fullAddress.trim(),
          city: d.city.trim() || city.trim() || 'Bharuch',
          state: d.state.trim() || stateName.trim() || 'Gujarat',
          pinCode: d.pinCode.trim() || pinCode.trim() || '392001',
          contactPerson: d.contactPerson.trim() || contactPerson.trim() || partyName.trim(),
          contactNumber: d.contactNumber.trim() || mobile.trim(),
          isDefault: d.isDefault,
        };
        if (d.existingId) {
          updateAddress(d.existingId, addrPayload);
        } else {
          addAddress({ partyId: editingParty.id, ...addrPayload });
        }
      }
    } else {
      const created = addParty({
        type,
        companyId: resolvedCompanyId,
        partyName: partyName.trim(),
        contactPerson: contactPerson.trim() || partyName.trim(),
        mobile: mobile.trim(),
        alternateMobile: alternateMobile.trim() || undefined,
        email: email.trim() || undefined,
        gstNumber: gstNumber.trim() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
        isSelf,
        remarks: remarks.trim() || undefined,
        status,
      });
      for (const d of validDrafts) {
        addAddress({
          partyId: created.id,
          addressName: d.addressName.trim() || 'Site Address',
          fullAddress: d.fullAddress.trim(),
          city: d.city.trim() || city.trim() || 'Bharuch',
          state: d.state.trim() || stateName.trim() || 'Gujarat',
          pinCode: d.pinCode.trim() || pinCode.trim() || '392001',
          contactPerson: d.contactPerson.trim() || contactPerson.trim() || partyName.trim(),
          contactNumber: d.contactNumber.trim() || mobile.trim(),
          isDefault: d.isDefault,
        });
      }
      onCreated?.(created);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingParty ? `Edit Party (${editingParty.partyCode})` : 'Add New Party'}
      subtitle="A single party can act as Customer, Supplier, or Both without creating duplicates."
      maxWidth="5xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-600">Party Type *</label>
              <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00254f] cursor-pointer" title="Mark if this is our own factory account (updates factory stock)">
                <input
                  type="checkbox"
                  checked={isSelf}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsSelf(checked);
                    if (checked) setType('Both');
                  }}
                  className="rounded border-slate-300 text-[#00254f]"
                />
                Self
              </label>
            </div>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as PartyType)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            >
              <option value="Customer">Customer</option>
              <option value="Supplier">Supplier</option>
              <option value="Both">Both (Customer & Supplier)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Party Name *</label>
            <input
              required
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder="e.g. Patel Infrastructure"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Person</label>
            <input
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="Primary contact"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Number *</label>
            <input
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="10-digit mobile"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusType)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Alt Mobile</label>
            <input
              value={alternateMobile}
              onChange={(e) => setAlternateMobile(e.target.value)}
              placeholder="Optional"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="accounts@company.in"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">GST Number</label>
            <input
              value={gstNumber}
              onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
              placeholder="24XXXXX0000X1Z5"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">City *</label>
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Bharuch / Surat"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">State *</label>
            <input
              required
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">PIN Code</label>
            <input
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value)}
              placeholder="392130"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Company Association + Remarks on 1 Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 items-end">
          <div className="lg:col-span-2 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mr-1">
                Company (Optional):
              </label>
              {[
                { id: 'none', label: 'Other / No Company' },
                { id: 'existing', label: 'Existing Company' },
                { id: 'new', label: 'New Company' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCompanyMode(opt.id as 'none' | 'existing' | 'new')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${companyMode === opt.id
                      ? 'bg-[#00254f] text-white border-[#00254f]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {companyMode === 'existing' && (
              <select
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
              >
                <option value="">-- Choose Company --</option>
                {state.companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.city})
                  </option>
                ))}
              </select>
            )}

            {companyMode === 'new' && (
              <input
                value={newCompanyName}
                onChange={(e) => setNewCompanyName(e.target.value)}
                placeholder="Enter new company name (e.g. Gujarat Infra LLP)"
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
            <input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional notes"
              className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Multiple Addresses Section */}
        <div className="p-3 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-blue-600" />
              Delivery / Billing Addresses ({addressesList.length})
            </span>
            <button
              type="button"
              onClick={addAnotherAddress}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold"
            >
              <Plus className="w-3 h-3" /> Add Another Address
            </button>
          </div>

          <div className="space-y-2">
            {addressesList.map((addr, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-white border border-slate-200/80 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">
                    Address #{idx + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateDraftAddress(idx, { isDefault: true })}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${addr.isDefault
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50'
                        }`}
                    >
                      <Star className="w-2.5 h-2.5" />
                      {addr.isDefault ? 'Default' : 'Set Default'}
                    </button>
                    {addressesList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeDraftAddress(idx)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        title="Remove address"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div>
                    <input
                      value={addr.addressName}
                      onChange={(e) => updateDraftAddress(idx, { addressName: e.target.value })}
                      placeholder="Label (e.g. Site 2 / Godown)"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      value={addr.fullAddress}
                      onChange={(e) => updateDraftAddress(idx, { fullAddress: e.target.value })}
                      placeholder="Full Address (Plot / Survey / Site)"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <input
                      value={addr.city}
                      onChange={(e) => updateDraftAddress(idx, { city: e.target.value })}
                      placeholder={city || 'City'}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs"
          >
            {editingParty ? 'Save Changes' : 'Create Party'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
