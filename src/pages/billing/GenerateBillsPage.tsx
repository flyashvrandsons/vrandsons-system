import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  FilePlus2,
  Plus,
  Printer,
  Receipt,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { GeneratedBillPrintModal } from '../../components/billing/GeneratedBillPrintModal';
import { Column, DataTable } from '../../components/ui/DataTable';
import { GeneratedBill, GeneratedBillGstType, GeneratedBillItem, GeneratedBillType } from '../../types/erp';
import { generateId, formatDate, formatINR, formatNumber, getTodayISO } from '../../utils/format';
import { round2 } from '../../utils/calculations';
import { isSupabaseConfigured } from '../../lib/supabase';

const GENERATED_BILLS_SQL = `-- Run once in Supabase SQL Editor
CREATE TABLE IF NOT EXISTS generated_bills (
    id TEXT PRIMARY KEY,
    bill_number TEXT NOT NULL,
    bill_type TEXT NOT NULL DEFAULT 'TAX INVOICE' CHECK (bill_type IN ('TAX INVOICE', 'RETAIL INVOICE', 'OTHER INVOICE')),
    date DATE NOT NULL,
    buyer_name TEXT NOT NULL DEFAULT '',
    bill_name TEXT DEFAULT '',
    address TEXT DEFAULT '',
    gst_number TEXT DEFAULT '',
    contact_no TEXT DEFAULT '',
    delivery_address TEXT DEFAULT '',
    gst_type TEXT NOT NULL DEFAULT 'IN-STATE' CHECK (gst_type IN ('IN-STATE', 'OUT-STATE', 'NONE')),
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_quantity NUMERIC NOT NULL DEFAULT 0,
    subtotal NUMERIC NOT NULL DEFAULT 0,
    cgst_percent NUMERIC NOT NULL DEFAULT 0,
    cgst_amount NUMERIC NOT NULL DEFAULT 0,
    sgst_percent NUMERIC NOT NULL DEFAULT 0,
    sgst_amount NUMERIC NOT NULL DEFAULT 0,
    igst_percent NUMERIC NOT NULL DEFAULT 0,
    igst_amount NUMERIC NOT NULL DEFAULT 0,
    round_off NUMERIC NOT NULL DEFAULT 0,
    grand_total NUMERIC NOT NULL DEFAULT 0,
    bank_branch TEXT DEFAULT '',
    cheque_no TEXT DEFAULT '',
    cheque_date TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
ALTER TABLE generated_bills ADD COLUMN IF NOT EXISTS round_off NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE generated_bills ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public full access policy" ON generated_bills;
CREATE POLICY "Public full access policy" ON generated_bills FOR ALL USING (true) WITH CHECK (true);`;

function getNextBillNumber(bills: GeneratedBill[]): string {
  let max = 0;
  for (const b of bills) {
    const match = String(b.billNumber || '').match(/(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return String(max + 1);
}

const BILL_TYPE_OPTIONS: GeneratedBillType[] = ['TAX INVOICE', 'RETAIL INVOICE', 'OTHER INVOICE'];
const GST_TYPE_OPTIONS: GeneratedBillGstType[] = ['IN-STATE', 'OUT-STATE', 'NONE'];

export const GenerateBillsPage: React.FC = () => {
  const {
    state,
    generatedBillsSchemaReady,
    addGeneratedBill,
    updateGeneratedBill,
    deleteGeneratedBill,
    addToast,
    requestConfirm,
  } = useERP();

  const bills = state.generatedBills || [];
  const nextSuggestedNumber = useMemo(() => getNextBillNumber(bills), [bills]);

  // Active editing state (null = creating new bill)
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [billType, setBillType] = useState<GeneratedBillType>('TAX INVOICE');
  const [billNumber, setBillNumber] = useState<string>(() => getNextBillNumber(bills));
  const [date, setDate] = useState<string>(getTodayISO());
  const [buyerName, setBuyerName] = useState<string>('');
  const [billName, setBillName] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [gstNumber, setGstNumber] = useState<string>('');
  const [contactNo, setContactNo] = useState<string>('');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [gstType, setGstType] = useState<GeneratedBillGstType>('IN-STATE');

  // Line items + draft item inputs
  const [items, setItems] = useState<GeneratedBillItem[]>([]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [draftProductName, setDraftProductName] = useState<string>('');
  const [draftHsnCode, setDraftHsnCode] = useState<string>('6901');
  const [draftQty, setDraftQty] = useState<string>('');
  const [draftRate, setDraftRate] = useState<string>('');

  // Footer Bank / Cheque & Taxes
  const [bankBranch, setBankBranch] = useState<string>('');
  const [chequeNo, setChequeNo] = useState<string>('');
  const [chequeDate, setChequeDate] = useState<string>('');
  const [cgstPercent, setCgstPercent] = useState<string>('0');
  const [sgstPercent, setSgstPercent] = useState<string>('0');
  const [igstPercent, setIgstPercent] = useState<string>('0');
  const [roundOff, setRoundOff] = useState<string>('0');

  // UI state
  const [billTypeFilter, setBillTypeFilter] = useState<'ALL' | GeneratedBillType>('ALL');
  const [printBill, setPrintBill] = useState<GeneratedBill | null>(null);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);

  const draftItemTotal = round2((Number(draftQty) || 0) * (Number(draftRate) || 0));

  const totalQuantity = useMemo(
    () => round2(items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)),
    [items]
  );

  const subtotal = useMemo(
    () => round2(items.reduce((sum, item) => sum + (Number(item.total) || 0), 0)),
    [items]
  );

  const cgstPctNum = gstType === 'IN-STATE' ? Number(cgstPercent) || 0 : 0;
  const sgstPctNum = gstType === 'IN-STATE' ? Number(sgstPercent) || 0 : 0;
  const igstPctNum = gstType === 'OUT-STATE' ? Number(igstPercent) || 0 : 0;

  const cgstAmount = round2((subtotal * cgstPctNum) / 100);
  const sgstAmount = round2((subtotal * sgstPctNum) / 100);
  const igstAmount = round2((subtotal * igstPctNum) / 100);
  const roundOffNum = Number(roundOff) || 0;
  const grandTotal = round2(subtotal + cgstAmount + sgstAmount + igstAmount + roundOffNum);

  // Selected party addresses if buyerName matches a registered party
  const matchedParty = useMemo(
    () =>
      state.parties.find(
        (p) => p.partyName.trim().toLowerCase() === buyerName.trim().toLowerCase()
      ) || null,
    [state.parties, buyerName]
  );

  const matchedPartyAddresses = useMemo(
    () =>
      matchedParty
        ? state.partyAddresses.filter((a) => a.partyId === matchedParty.id)
        : [],
    [state.partyAddresses, matchedParty]
  );

  const resetForm = (customNextNumber?: string) => {
    setEditingBillId(null);
    setBillType('TAX INVOICE');
    setBillNumber(customNextNumber ?? nextSuggestedNumber);
    setDate(getTodayISO());
    setBuyerName('');
    setBillName('');
    setAddress('');
    setGstNumber('');
    setContactNo('');
    setDeliveryAddress('');
    setGstType('IN-STATE');
    setItems([]);
    setEditingItemId(null);
    setDraftProductName('');
    setDraftHsnCode('6901');
    setDraftQty('');
    setDraftRate('');
    setBankBranch('');
    setChequeNo('');
    setChequeDate('');
    setCgstPercent('0');
    setSgstPercent('0');
    setIgstPercent('0');
    setRoundOff('0');
  };

  const loadBillIntoForm = (bill: GeneratedBill) => {
    setEditingBillId(bill.id);
    setBillType(bill.billType);
    setBillNumber(bill.billNumber);
    setDate(bill.date);
    setBuyerName(bill.buyerName);
    setBillName(bill.billName);
    setAddress(bill.address);
    setGstNumber(bill.gstNumber);
    setContactNo(bill.contactNo);
    setDeliveryAddress(bill.deliveryAddress);
    setGstType(bill.gstType);
    setItems(bill.items || []);
    setEditingItemId(null);
    setDraftProductName('');
    setDraftHsnCode('6901');
    setDraftQty('');
    setDraftRate('');
    setBankBranch(bill.bankBranch || '');
    setChequeNo(bill.chequeNo || '');
    setChequeDate(bill.chequeDate || '');
    setCgstPercent(String(bill.cgstPercent ?? 0));
    setSgstPercent(String(bill.sgstPercent ?? 0));
    setIgstPercent(String(bill.igstPercent ?? 0));
    setRoundOff(String(bill.roundOff ?? 0));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBuyerNameChange = (value: string) => {
    setBuyerName(value);
    const found = state.parties.find(
      (p) => p.partyName.trim().toLowerCase() === value.trim().toLowerCase()
    );
    if (found) {
      const defAddr =
        state.partyAddresses.find((a) => a.partyId === found.id && a.isDefault) ||
        state.partyAddresses.find((a) => a.partyId === found.id);
      const formattedAddr = defAddr
        ? [defAddr.fullAddress, defAddr.city, defAddr.state].filter(Boolean).join(', ')
        : [found.city, found.state, found.pinCode].filter(Boolean).join(', ');
      if (!billName.trim()) setBillName(found.partyName);
      setAddress(formattedAddr);
      setGstNumber(found.gstNumber || '');
      setContactNo(found.mobile || '');
      if (defAddr) {
        setDeliveryAddress([defAddr.fullAddress, defAddr.city].filter(Boolean).join(', '));
      }
    }
  };

  const handleProductNameChange = (value: string) => {
    setDraftProductName(value);
    const found = state.products.find(
      (p) => p.name.trim().toLowerCase() === value.trim().toLowerCase()
    );
    if (found && (!draftRate || Number(draftRate) === 0)) {
      setDraftRate(String(found.defaultSellingRate || 0));
    }
  };

  const handleGstTypeChange = (nextType: GeneratedBillGstType) => {
    setGstType(nextType);
    if (nextType === 'IN-STATE') {
      setIgstPercent('0');
    } else if (nextType === 'OUT-STATE') {
      setCgstPercent('0');
      setSgstPercent('0');
    } else {
      setCgstPercent('0');
      setSgstPercent('0');
      setIgstPercent('0');
    }
  };

  const handleAddOrUpdateItem = () => {
    const cleanName = draftProductName.trim();
    const qtyNum = Number(draftQty);
    const rateNum = Number(draftRate);
    if (!cleanName) {
      addToast({ type: 'error', title: 'Enter Product Name' });
      return;
    }
    if (!qtyNum || qtyNum <= 0) {
      addToast({ type: 'error', title: 'Enter valid Quantity' });
      return;
    }
    if (isNaN(rateNum) || rateNum < 0) {
      addToast({ type: 'error', title: 'Enter valid Rate' });
      return;
    }

    const rowTotal = round2(qtyNum * rateNum);
    const cleanHsn = draftHsnCode.trim() || '6901';
    if (editingItemId) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === editingItemId
            ? { ...it, productName: cleanName, hsnCode: cleanHsn, quantity: qtyNum, rate: rateNum, total: rowTotal }
            : it
        )
      );
      setEditingItemId(null);
    } else {
      setItems((prev) => [
        ...prev,
        {
          id: generateId('gitem'),
          productName: cleanName,
          hsnCode: cleanHsn,
          quantity: qtyNum,
          rate: rateNum,
          total: rowTotal,
        },
      ]);
    }
    setDraftProductName('');
    setDraftHsnCode('6901');
    setDraftQty('');
    setDraftRate('');
  };

  const handleEditItem = (item: GeneratedBillItem) => {
    setEditingItemId(item.id);
    setDraftProductName(item.productName);
    setDraftHsnCode(item.hsnCode || '6901');
    setDraftQty(String(item.quantity));
    setDraftRate(String(item.rate));
  };

  const handleCancelItemDraft = () => {
    setEditingItemId(null);
    setDraftProductName('');
    setDraftHsnCode('6901');
    setDraftQty('');
    setDraftRate('');
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
    if (editingItemId === id) handleCancelItemDraft();
  };

  const buildPayload = (): Omit<GeneratedBill, 'id' | 'createdAt'> => ({
    billNumber: billNumber.trim() || nextSuggestedNumber,
    billType,
    date: date || getTodayISO(),
    buyerName: buyerName.trim(),
    billName: billName.trim(),
    address: address.trim(),
    gstNumber: gstNumber.trim().toUpperCase(),
    contactNo: contactNo.trim(),
    deliveryAddress: deliveryAddress.trim(),
    gstType,
    items,
    totalQuantity,
    subtotal,
    cgstPercent: cgstPctNum,
    cgstAmount,
    sgstPercent: sgstPctNum,
    sgstAmount,
    igstPercent: igstPctNum,
    igstAmount,
    roundOff: roundOffNum,
    grandTotal,
    bankBranch: bankBranch.trim(),
    chequeNo: chequeNo.trim(),
    chequeDate: chequeDate.trim(),
  });

  const validateForSave = (): boolean => {
    if (!buyerName.trim() && !billName.trim()) {
      addToast({ type: 'error', title: 'Enter Buyer Name or Bill Name' });
      return false;
    }
    if (items.length === 0) {
      addToast({ type: 'error', title: 'Add at least one product item to the bill' });
      return false;
    }
    return true;
  };

  const handleSave = (): GeneratedBill | null => {
    if (!validateForSave()) return null;
    const payload = buildPayload();
    if (editingBillId) {
      const updated = updateGeneratedBill(editingBillId, payload);
      return updated;
    }
    const created = addGeneratedBill(payload);
    setEditingBillId(created.id);
    return created;
  };

  const handleSaveAndPrint = () => {
    if (items.length === 0 && draftProductName.trim() && Number(draftQty) > 0) {
      addToast({
        type: 'warning',
        title: 'Click Add on the product row first',
        description: 'Add the item into the bill table before saving/printing.',
      });
      return;
    }
    const saved = handleSave();
    if (saved) {
      setPrintBill(saved);
    }
  };

  const handlePrintPreviewOnly = () => {
    if (items.length === 0) {
      addToast({ type: 'error', title: 'Add at least one product item before printing' });
      return;
    }
    const preview: GeneratedBill = {
      id: editingBillId || 'preview',
      ...buildPayload(),
    };
    setPrintBill(preview);
  };

  const handleDeleteCurrent = () => {
    if (!editingBillId) return;
    requestConfirm({
      title: `Delete Bill #${billNumber}?`,
      message: 'This generated bill will be permanently removed.',
      confirmLabel: 'Delete Bill',
      danger: true,
      onConfirm: () => {
        deleteGeneratedBill(editingBillId);
        resetForm();
      },
    });
  };

  const filteredBills = useMemo(() => {
    if (billTypeFilter === 'ALL') return bills;
    return bills.filter((b) => b.billType === billTypeFilter);
  }, [bills, billTypeFilter]);

  const stats = useMemo(() => {
    const totalValue = bills.reduce((s, b) => s + (Number(b.grandTotal) || 0), 0);
    const taxCount = bills.filter((b) => b.billType === 'TAX INVOICE').length;
    const retailCount = bills.filter((b) => b.billType === 'RETAIL INVOICE').length;
    const otherCount = bills.filter((b) => b.billType === 'OTHER INVOICE').length;
    return { count: bills.length, totalValue, taxCount, retailCount, otherCount };
  }, [bills]);

  const columns: Column<GeneratedBill>[] = [
    {
      key: 'billNumber',
      header: 'Bill No.',
      sortValue: (r) => r.billNumber,
      exportValue: (r) => `#${r.billNumber}`,
      render: (r) => (
        <div>
          <span className="font-bold text-[#00254f]">#{r.billNumber}</span>
          <p className="text-[11px] text-slate-500">{formatDate(r.date)}</p>
        </div>
      ),
    },
    {
      key: 'billType',
      header: 'Bill Type',
      sortValue: (r) => r.billType,
      exportValue: (r) => r.billType,
      render: (r) => {
        const tone =
          r.billType === 'TAX INVOICE'
            ? 'bg-blue-50 text-blue-700 border-blue-200'
            : r.billType === 'RETAIL INVOICE'
            ? 'bg-amber-50 text-amber-700 border-amber-200'
            : 'bg-slate-100 text-slate-700 border-slate-200';
        return (
          <div className="space-y-1">
            <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold border ${tone}`}>
              {r.billType}
            </span>
            <p className="text-[11px] text-slate-500">{r.gstType}</p>
          </div>
        );
      },
    },
    {
      key: 'buyer',
      header: 'Buyer & Bill Name',
      sortValue: (r) => r.buyerName || r.billName,
      exportValue: (r) => [r.buyerName, r.billName].filter(Boolean).join(' / '),
      render: (r) => (
        <div className="max-w-xs">
          <p className="font-semibold text-slate-900 truncate">{r.buyerName || '-'}</p>
          {r.billName && (
            <p className="text-xs text-slate-500 truncate">Bill Name: {r.billName}</p>
          )}
          {r.contactNo && <p className="text-[11px] text-slate-400">{r.contactNo}</p>}
        </div>
      ),
    },
    {
      key: 'items',
      header: 'Items & Qty',
      sortValue: (r) => r.totalQuantity,
      exportValue: (r) =>
        `${r.items.map((i) => `${i.productName} (${i.quantity} @ ${i.rate})`).join('; ')}`,
      render: (r) => (
        <div>
          <p className="text-xs font-medium text-slate-800">
            {r.items.length} item{r.items.length === 1 ? '' : 's'} &middot;{' '}
            <span className="font-semibold">{formatNumber(r.totalQuantity, 2)} qty</span>
          </p>
          <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
            {r.items.map((i) => i.productName).join(', ')}
          </p>
        </div>
      ),
    },
    {
      key: 'subtotal',
      header: 'Subtotal & GST',
      align: 'right',
      sortValue: (r) => r.subtotal,
      exportValue: (r) => r.subtotal,
      render: (r) => {
        const totalGst = round2((r.cgstAmount || 0) + (r.sgstAmount || 0) + (r.igstAmount || 0));
        return (
          <div className="text-right tabular-nums">
            <p className="font-medium text-slate-800">{formatINR(r.subtotal, true)}</p>
            <p className="text-[11px] text-slate-500">
              GST: {formatINR(totalGst, true)}
            </p>
          </div>
        );
      },
    },
    {
      key: 'grandTotal',
      header: 'Grand Total',
      align: 'right',
      sortValue: (r) => r.grandTotal,
      exportValue: (r) => r.grandTotal,
      render: (r) => (
        <span className="font-bold text-[#00254f] tabular-nums">
          {formatINR(r.grandTotal, true)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'center',
      exportValue: () => '',
      render: (r) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              loadBillIntoForm(r);
            }}
            title="Edit / Load in Form"
            className="p-1.5 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPrintBill(r);
            }}
            title="Print Bill"
            className="p-1.5 rounded-lg text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              requestConfirm({
                title: `Delete Bill #${r.billNumber}?`,
                message: `Remove generated bill for ${r.buyerName || r.billName || 'customer'}?`,
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => {
                  deleteGeneratedBill(r.id);
                  if (editingBillId === r.id) resetForm();
                },
              });
            }}
            title="Delete Bill"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const handleCopySql = () => {
    navigator.clipboard.writeText(GENERATED_BILLS_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
    addToast({ type: 'info', title: 'SQL copied', description: 'Paste & Run in Supabase SQL Editor.' });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#00254f] text-white shadow-sm">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Generate Bills</h1>
              <p className="text-sm text-slate-500">
                Create, save, manage and print Tax, Retail &amp; Other Customer Bills without affecting stock or ledgers.
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => resetForm()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00254f] text-white text-sm font-semibold hover:bg-[#00326b] transition-colors shadow-sm self-start sm:self-auto"
        >
          <FilePlus2 className="w-4 h-4" />
          New Bill
        </button>
      </div>

      {/* Optional SQL Banner if generated_bills table is not yet in Supabase */}
      {isSupabaseConfigured && !generatedBillsSchemaReady && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-900 space-y-0.5">
            <p className="font-bold">Cloud Table Setup Recommended (generated_bills)</p>
            <p className="text-amber-800">
              Bills work and save in this browser right now. Run{' '}
              <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
                supabase_generated_bills_migration.sql
              </code>{' '}
              in Supabase SQL Editor to sync Generated Bills across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySql}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 shrink-0 self-start sm:self-auto"
          >
            {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSql ? 'Copied SQL' : 'Copy Migration SQL'}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Bills</p>
          <p className="text-2xl font-bold text-[#00254f] mt-1">{stats.count}</p>
          <p className="text-xs text-slate-400 mt-0.5">Saved customer bills</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Billed Value</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(stats.totalValue, true)}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Cumulative grand total</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tax &amp; Retail</p>
          <p className="text-2xl font-bold text-blue-700 mt-1">
            {stats.taxCount} / {stats.retailCount}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Tax Invoice / Retail Invoice</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Other Invoices</p>
          <p className="text-2xl font-bold text-[#fe7702] mt-1">{stats.otherCount}</p>
          <p className="text-xs text-slate-400 mt-0.5">Custom / Other bill entries</p>
        </div>
      </div>

      {/* Customer Bill Builder Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#00254f] to-[#003670] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-white">
            <Receipt className="w-4 h-4 text-[#fe7702]" />
            <h2 className="text-base font-bold tracking-wide">
              {editingBillId ? `Customer Bill — Editing #${billNumber}` : 'Customer Bill'}
            </h2>
          </div>
          {editingBillId && (
            <span className="px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-100 text-xs font-semibold">
              Editing Saved Bill
            </span>
          )}
        </div>

        <div className="p-5 space-y-5">
          {/* Header & Customer Info Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bill Type</label>
              <select
                value={billType}
                onChange={(e) => setBillType(e.target.value as GeneratedBillType)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-[#00254f]"
              >
                {BILL_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bill No.</label>
              <input
                type="text"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="e.g. 1"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold text-slate-900"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">GST Type</label>
              <select
                value={gstType}
                onChange={(e) => handleGstTypeChange(e.target.value as GeneratedBillGstType)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              >
                {GST_TYPE_OPTIONS.map((gt) => (
                  <option key={gt} value={gt}>
                    {gt === 'IN-STATE'
                      ? 'IN-STATE (CGST + SGST)'
                      : gt === 'OUT-STATE'
                      ? 'OUT-STATE (IGST)'
                      : 'NONE (Non-GST)'}
                  </option>
                ))}
              </select>
            </div>

            {/* Row 2 */}
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Buyer Name
              </label>
              <input
                type="text"
                list="generate-bills-buyer-list"
                value={buyerName}
                onChange={(e) => handleBuyerNameChange(e.target.value)}
                placeholder="Select party or enter buyer name"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <datalist id="generate-bills-buyer-list">
                {state.parties.map((p) => (
                  <option key={p.id} value={p.partyName} />
                ))}
              </datalist>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bill Name</label>
              <input
                type="text"
                value={billName}
                onChange={(e) => setBillName(e.target.value)}
                placeholder="Firm / Billing name on invoice"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contact No.</label>
              <input
                type="text"
                value={contactNo}
                onChange={(e) => setContactNo(e.target.value)}
                placeholder="Phone / Mobile"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">GST</label>
              <input
                type="text"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                placeholder="Buyer GSTIN"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase"
              />
            </div>

            {/* Row 3 */}
            <div className="md:col-span-6">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Customer billing address"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-6">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                D.Add (Delivery Address)
              </label>
              <input
                type="text"
                list="generate-bills-dadd-list"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Site / Delivery address"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <datalist id="generate-bills-dadd-list">
                {matchedPartyAddresses.map((addr) => (
                  <option
                    key={addr.id}
                    value={[addr.addressName, addr.fullAddress, addr.city].filter(Boolean).join(', ')}
                  />
                ))}
              </datalist>
            </div>
          </div>

          {/* Product Item Entry Bar */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  list="generate-bills-product-list"
                  value={draftProductName}
                  onChange={(e) => handleProductNameChange(e.target.value)}
                  placeholder="Select or type product name"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <datalist id="generate-bills-product-list">
                  {state.products.map((p) => (
                    <option key={p.id} value={p.name} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1">HSN/S</label>
                <input
                  type="text"
                  value={draftHsnCode}
                  onChange={(e) => setDraftHsnCode(e.target.value)}
                  placeholder="6901"
                  className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draftQty}
                  onChange={(e) => setDraftQty(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rate</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={draftRate}
                  onChange={(e) => setDraftRate(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Total</label>
                <div className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-100 font-bold text-slate-900 tabular-nums">
                  {formatINR(draftItemTotal, true)}
                </div>
              </div>

              <div className="sm:col-span-2 flex gap-2">
                <button
                  type="button"
                  onClick={handleAddOrUpdateItem}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#00254f] text-white text-xs font-semibold hover:bg-[#003470] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {editingItemId ? 'Update' : 'Add'}
                </button>
                <button
                  type="button"
                  onClick={handleCancelItemDraft}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700">
                      <th className="py-2.5 px-3 text-left w-12">Sr.</th>
                      <th className="py-2.5 px-3 text-left">Product Name</th>
                      <th className="py-2.5 px-3 text-center w-24">HSN/S</th>
                      <th className="py-2.5 px-3 text-right w-32">Quantity</th>
                      <th className="py-2.5 px-3 text-right w-32">Rate</th>
                      <th className="py-2.5 px-3 text-right w-36">Total</th>
                      <th className="py-2.5 px-3 text-center w-24">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-xs text-slate-400">
                          No products added yet. Enter Product Name, Quantity &amp; Rate above and click{' '}
                          <strong>Add</strong>.
                        </td>
                      </tr>
                    ) : (
                      items.map((item, idx) => (
                        <tr
                          key={item.id}
                          className={
                            editingItemId === item.id
                              ? 'bg-blue-50/70'
                              : 'hover:bg-slate-50/80 transition-colors'
                          }
                        >
                          <td className="py-2.5 px-3 text-xs text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {item.productName}
                          </td>
                          <td className="py-2.5 px-3 text-center text-xs text-slate-600 tabular-nums">
                            {item.hsnCode || '6901'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-slate-800">
                            {formatNumber(item.quantity, 2)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-slate-800">
                            {formatINR(item.rate, true)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[#00254f]">
                            {formatINR(item.total, true)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleEditItem(item)}
                                title="Edit item"
                                className="p-1 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(item.id)}
                                title="Remove item"
                                className="p-1 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900 text-xs">
                      <td colSpan={3} className="py-2.5 px-3 text-right uppercase tracking-wider">
                        Total :
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-sm">
                        {formatNumber(totalQuantity, 2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400">—</td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-sm text-[#00254f]">
                        {formatINR(subtotal, true)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>

          {/* Bank / Cheque & Tax Calculation Footer */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
            {/* Left: Bank & Cheque Details */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5 content-start">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank &amp; Branch
                </label>
                <input
                  type="text"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                  placeholder="Optional bank name & branch"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cheque NO.
                </label>
                <input
                  type="text"
                  value={chequeNo}
                  onChange={(e) => setChequeNo(e.target.value)}
                  placeholder="Optional cheque number"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CHQ. Date
                </label>
                <input
                  type="date"
                  value={chequeDate}
                  onChange={(e) => setChequeDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Right: CGST / SGST / IGST & Grand Total */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <div className="grid grid-cols-12 gap-2 items-center text-xs">
                <label className="col-span-4 font-semibold text-slate-700">CGST (+) :</label>
                <div className="col-span-3 relative">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={gstType !== 'IN-STATE'}
                    value={gstType === 'IN-STATE' ? cgstPercent : '0'}
                    onChange={(e) => setCgstPercent(e.target.value)}
                    className="w-full px-2.5 py-1.5 pr-6 text-right text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-400 tabular-nums"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                    %
                  </span>
                </div>
                <div className="col-span-5 px-2.5 py-1.5 text-right text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 tabular-nums">
                  {formatINR(cgstAmount, true)}
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2 items-center text-xs">
                <label className="col-span-4 font-semibold text-slate-700">SGST (+) :</label>
                <div className="col-span-3 relative">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={gstType !== 'IN-STATE'}
                    value={gstType === 'IN-STATE' ? sgstPercent : '0'}
                    onChange={(e) => setSgstPercent(e.target.value)}
                    className="w-full px-2.5 py-1.5 pr-6 text-right text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-400 tabular-nums"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                    %
                  </span>
                </div>
                <div className="col-span-5 px-2.5 py-1.5 text-right text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 tabular-nums">
                  {formatINR(sgstAmount, true)}
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2 items-center text-xs">
                <label className="col-span-4 font-semibold text-slate-700">IGST (+) :</label>
                <div className="col-span-3 relative">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={gstType !== 'OUT-STATE'}
                    value={gstType === 'OUT-STATE' ? igstPercent : '0'}
                    onChange={(e) => setIgstPercent(e.target.value)}
                    className="w-full px-2.5 py-1.5 pr-6 text-right text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-400 tabular-nums"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                    %
                  </span>
                </div>
                <div className="col-span-5 px-2.5 py-1.5 text-right text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 tabular-nums">
                  {formatINR(igstAmount, true)}
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2 items-center text-xs">
                <label className="col-span-4 font-semibold text-slate-700">Round Off :</label>
                <div className="col-span-3">
                  <button
                    type="button"
                    onClick={() => {
                      const pre = subtotal + cgstAmount + sgstAmount + igstAmount;
                      setRoundOff(String(round2(Math.round(pre) - pre)));
                    }}
                    className="w-full px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white text-blue-700 hover:bg-blue-50"
                  >
                    Auto
                  </button>
                </div>
                <div className="col-span-5">
                  <input
                    type="number"
                    step="0.01"
                    value={roundOff}
                    onChange={(e) => setRoundOff(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-right text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <span className="text-sm font-bold text-[#00254f]">Grand Total :</span>
                <span className="text-xl font-extrabold text-[#00254f] tabular-nums">
                  {formatINR(grandTotal, true)}
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => handleSave()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00254f] text-white text-sm font-semibold hover:bg-[#003470] transition-colors shadow-sm"
            >
              <Save className="w-4 h-4" />
              Save
            </button>

            <button
              type="button"
              onClick={handleSaveAndPrint}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#fe7702] text-white text-sm font-semibold hover:bg-[#e56a00] transition-colors shadow-sm"
            >
              <Printer className="w-4 h-4" />
              Save &amp; Print
            </button>

            <button
              type="button"
              onClick={handlePrintPreviewOnly}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              Print Preview
            </button>

            <button
              type="button"
              disabled={!editingBillId}
              onClick={handleDeleteCurrent}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-sm font-semibold hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>

            <button
              type="button"
              onClick={() => resetForm()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
          </div>
        </div>
      </div>

      {/* Saved Generated Bills Register */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Generated Bills Register</h2>
            <p className="text-xs text-slate-500">
              Click any bill to edit in the form above, print A4 PDF, or export all bills to CSV.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'TAX INVOICE', 'RETAIL INVOICE', 'OTHER INVOICE'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setBillTypeFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  billTypeFilter === tab
                    ? 'bg-[#00254f] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab === 'ALL' ? 'All Bills' : tab}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          data={filteredBills}
          columns={columns}
          keyField={(r) => r.id}
          dateAccessor={(r) => r.date}
          onRowClick={(r) => loadBillIntoForm(r)}
          searchPlaceholder="Search by bill no., buyer, bill name, GST, product..."
          searchFilter={(r, q) => {
            const term = q.toLowerCase();
            return (
              r.billNumber.toLowerCase().includes(term) ||
              r.buyerName.toLowerCase().includes(term) ||
              r.billName.toLowerCase().includes(term) ||
              r.gstNumber.toLowerCase().includes(term) ||
              r.contactNo.toLowerCase().includes(term) ||
              r.items.some((i) => i.productName.toLowerCase().includes(term))
            );
          }}
          exportFilename="generated_bills"
          emptyMessage="No generated bills yet. Fill the Customer Bill form above and click Save."
        />
      </div>

      {/* Print Modal */}
      <GeneratedBillPrintModal bill={printBill} onClose={() => setPrintBill(null)} />
    </div>
  );
};
