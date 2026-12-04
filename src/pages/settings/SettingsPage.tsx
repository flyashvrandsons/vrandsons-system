import React, { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Save, RotateCcw, Trash2 } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { GstMode, VehicleType } from '../../types/erp';

export const SettingsPage: React.FC = () => {
  const { state, updateSettings, resetDemoData, clearAllData, requestConfirm } = useERP();
  const [form, setForm] = useState(state.settings);
  const [newPaymentMode, setNewPaymentMode] = useState('');

  useEffect(() => {
    setForm(state.settings);
  }, [state.settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <SettingsIcon className="w-6 h-6 text-blue-600" />
            ERP Settings
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure Business Profile, GST Billing, Bank Details, Document Prefixes & Operational Defaults.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              requestConfirm({
                title: 'Clear All Data',
                message: 'This will remove all parties, inventory, production, invoices, bills, payments, and vehicles so you can start completely fresh.',
                confirmLabel: 'Clear All Data',
                danger: true,
                onConfirm: clearAllData,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear All Data
          </button>
          <button
            type="button"
            onClick={() =>
              requestConfirm({
                title: 'Restore Sample Demo Data',
                message: 'This will load the Gujarat Brick ERP sample dataset.',
                confirmLabel: 'Load Sample Data',
                danger: false,
                onConfirm: resetDemoData,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Load Sample Data
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* Business Profile */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">Business Profile (Used on Invoices & Statements)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Business Name</label>
              <input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN</label>
              <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Factory Address</label>
              <input value={form.factoryAddress} onChange={(e) => setForm({ ...form, factoryAddress: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">City</label>
              <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">State</label>
              <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">PIN Code</label>
              <input value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
        </div>

        {/* Billing & Bank */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">Billing, GST & Bank Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-5">
              <input type="checkbox" checked={form.gstEnabled} onChange={(e) => setForm({ ...form, gstEnabled: e.target.checked })} className="rounded text-blue-600" />
              Enable GST Billing
            </label>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default GST %</label>
              <input type="number" value={form.defaultTaxPercent} onChange={(e) => setForm({ ...form, defaultTaxPercent: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default GST Mode</label>
              <select value={form.gstMode} onChange={(e) => setForm({ ...form, gstMode: e.target.value as GstMode })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="CGST_SGST">CGST + SGST</option>
                <option value="IGST">IGST</option>
                <option value="NONE">Non-GST</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Financial Year</label>
              <input value={form.financialYear} onChange={(e) => setForm({ ...form, financialYear: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Name</label>
              <input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Account Number</label>
              <input value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">IFSC Code</label>
              <input value={form.ifscCode} onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Branch</label>
              <input value={form.branchName} onChange={(e) => setForm({ ...form, branchName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Terms</label>
              <input value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Footer Notes</label>
              <input value={form.invoiceNotes} onChange={(e) => setForm({ ...form, invoiceNotes: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
        </div>

        {/* Numbering & Operational Defaults */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">Document Numbering Prefixes & Operational Defaults</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { k: 'inwardPrefix', l: 'Inward Prefix' },
              { k: 'outwardPrefix', l: 'Outward Prefix' },
              { k: 'productionPrefix', l: 'Production Prefix' },
              { k: 'purchasePrefix', l: 'Purchase Prefix' },
              { k: 'invoicePrefix', l: 'Invoice Prefix' },
              { k: 'receiptPrefix', l: 'Receipt Prefix' },
              { k: 'paymentPrefix', l: 'Supplier Pay Prefix' },
              { k: 'adjustmentPrefix', l: 'Adjustment Prefix' },
            ].map((item) => (
              <div key={item.k}>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{item.l}</label>
                <input
                  value={(form as any)[item.k]}
                  onChange={(e) => setForm({ ...form, [item.k]: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl font-mono uppercase"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default Delivery Person</label>
              <input value={form.defaultDeliveryPerson} onChange={(e) => setForm({ ...form, defaultDeliveryPerson: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default Vehicle Type</label>
              <select value={form.defaultVehicleType} onChange={(e) => setForm({ ...form, defaultVehicleType: e.target.value as VehicleType })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="Own">Own</option>
                <option value="Hired">Hired</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default Payment Terms (Days)</label>
              <input type="number" value={form.defaultPaymentTermsDays} onChange={(e) => setForm({ ...form, defaultPaymentTermsDays: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
        </div>

        {/* Payment Modes Configuration */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-xs">
          <div className="border-b border-slate-100 pb-2">
            <h2 className="text-base font-bold text-slate-900">Payment Modes & Methods</h2>
            <p className="text-xs text-slate-500 mt-0.5">Manage custom payment modes used across Inward, Outward, and Payment settlement dialogs.</p>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            {(form.paymentModes || ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other']).map((mode) => (
              <span
                key={mode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold border border-slate-200 shadow-2xs"
              >
                {mode}
                {!['Bank Transfer', 'Cash'].includes(mode) && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm({
                        ...form,
                        paymentModes: (form.paymentModes || []).filter((m) => m !== mode),
                      });
                    }}
                    className="text-slate-400 hover:text-rose-600 font-bold ml-1 transition-colors"
                    title="Remove mode"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 max-w-md pt-1">
            <input
              type="text"
              value={newPaymentMode}
              onChange={(e) => setNewPaymentMode(e.target.value)}
              placeholder="e.g. RTGS, NEFT, Demand Draft..."
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (newPaymentMode.trim()) {
                    const trimmed = newPaymentMode.trim();
                    const existing = form.paymentModes || ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other'];
                    if (!existing.includes(trimmed)) {
                      setForm({ ...form, paymentModes: [...existing, trimmed] });
                    }
                    setNewPaymentMode('');
                  }
                }
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (newPaymentMode.trim()) {
                  const trimmed = newPaymentMode.trim();
                  const existing = form.paymentModes || ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other'];
                  if (!existing.includes(trimmed)) {
                    setForm({ ...form, paymentModes: [...existing, trimmed] });
                  }
                  setNewPaymentMode('');
                }
              }}
              className="px-4 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl text-xs font-bold border border-blue-200"
            >
              + Add Mode
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm">
            <Save className="w-4 h-4" /> Save Settings
          </button>
        </div>
      </form>
    </div>
  );
};
