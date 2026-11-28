import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  MapPin,
  Phone,
  Mail,
  Plus,
  Pencil,
  Trash2,
  Star,
  Printer,
  Wallet,
  Scale,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  getPartyFinancialSummary,
  getPurchaseBillFinancials,
  getSalesInvoiceFinancials,
} from '../../utils/calculations';
import { formatDate, formatINR, formatNumber } from '../../utils/format';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { PartyFormModal } from '../../components/parties/PartyFormModal';
import { PaymentModal } from '../../components/payments/PaymentModal';
import { PartyAddress } from '../../types/erp';

type HistoryTab =
  | 'All'
  | 'Sales'
  | 'Purchases'
  | 'Customer Payments'
  | 'Supplier Payments'
  | 'Credit Notes'
  | 'Debit Notes'
  | 'Adjustments';

interface UnifiedTxnRow {
  id: string;
  date: string;
  txnNumber: string;
  type: string;
  category: HistoryTab;
  description: string;
  quantity: string;
  unit: string;
  rate: string;
  totalAmount: number;
  paidReceivedAmount: number;
  pendingAmount: number;
  paymentStatus: string;
  challanNumber: string;
  vehicleNumber: string;
}

export const PartyProfilePage: React.FC = () => {
  const { partyId } = useParams<{ partyId: string }>();
  const navigate = useNavigate();
  const { state, addAddress, updateAddress, deleteAddress, setDefaultAddress, requestConfirm } = useERP();

  const party = state.parties.find((p) => p.id === partyId);
  const company = state.companies.find((c) => c.id === party?.companyId);
  const summary = party ? getPartyFinancialSummary(state, party.id) : null;
  const addresses = state.partyAddresses.filter((a) => a.partyId === partyId);

  const [activeTab, setActiveTab] = useState<HistoryTab>('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [editPartyOpen, setEditPartyOpen] = useState(false);
  const [payModal, setPayModal] = useState<'CustomerReceipt' | 'SupplierPayment' | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);

  // Address modal state
  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [editingAddr, setEditingAddr] = useState<PartyAddress | null>(null);
  const [addrName, setAddrName] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('Gujarat');
  const [addrPin, setAddrPin] = useState('');
  const [addrContact, setAddrContact] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrInstr, setAddrInstr] = useState('');
  const [addrDefault, setAddrDefault] = useState(false);

  const openNewAddress = () => {
    setEditingAddr(null);
    setAddrName('');
    setFullAddress('');
    setAddrCity(party?.city || '');
    setAddrState(party?.state || 'Gujarat');
    setAddrPin(party?.pinCode || '');
    setAddrContact(party?.contactPerson || '');
    setAddrPhone(party?.mobile || '');
    setAddrInstr('');
    setAddrDefault(addresses.length === 0);
    setAddrModalOpen(true);
  };

  const openEditAddress = (a: PartyAddress) => {
    setEditingAddr(a);
    setAddrName(a.addressName);
    setFullAddress(a.fullAddress);
    setAddrCity(a.city);
    setAddrState(a.state);
    setAddrPin(a.pinCode);
    setAddrContact(a.contactPerson);
    setAddrPhone(a.contactNumber);
    setAddrInstr(a.deliveryInstructions || '');
    setAddrDefault(a.isDefault);
    setAddrModalOpen(true);
  };

  const saveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!party || !addrName.trim() || !fullAddress.trim()) return;
    if (editingAddr) {
      updateAddress(editingAddr.id, {
        addressName: addrName.trim(),
        fullAddress: fullAddress.trim(),
        city: addrCity.trim(),
        state: addrState.trim(),
        pinCode: addrPin.trim(),
        contactPerson: addrContact.trim(),
        contactNumber: addrPhone.trim(),
        deliveryInstructions: addrInstr.trim() || undefined,
        isDefault: addrDefault,
      });
    } else {
      addAddress({
        partyId: party.id,
        addressName: addrName.trim(),
        fullAddress: fullAddress.trim(),
        city: addrCity.trim(),
        state: addrState.trim(),
        pinCode: addrPin.trim(),
        contactPerson: addrContact.trim(),
        contactNumber: addrPhone.trim(),
        deliveryInstructions: addrInstr.trim() || undefined,
        isDefault: addrDefault,
      });
    }
    setAddrModalOpen(false);
  };

  // Unified transaction history
  const transactions = useMemo<UnifiedTxnRow[]>(() => {
    if (!party) return [];
    const list: UnifiedTxnRow[] = [];

    // Sales
    for (const inv of state.salesInvoices.filter((i) => i.partyId === party.id)) {
      const prod = state.products.find((p) => p.id === inv.productId);
      const fin = getSalesInvoiceFinancials(state, inv);
      list.push({
        id: `sale_${inv.id}`,
        date: inv.date,
        txnNumber: inv.invoiceNumber,
        type: 'Sales Invoice',
        category: 'Sales',
        description: prod?.name || 'Bricks Sale',
        quantity: formatNumber(inv.quantity),
        unit: inv.unit,
        rate: `${formatINR(inv.rate)} (${inv.rateUnit})`,
        totalAmount: inv.finalAmount,
        paidReceivedAmount: fin.settledAmount,
        pendingAmount: fin.pendingAmount,
        paymentStatus: fin.status,
        challanNumber: inv.challanNumber || '-',
        vehicleNumber: inv.vehicleNumber || '-',
      });
    }

    // Purchases
    for (const bill of state.purchaseBills.filter((b) => b.partyId === party.id)) {
      const mat = state.rawMaterials.find((m) => m.id === bill.rawMaterialId);
      const fin = getPurchaseBillFinancials(state, bill);
      list.push({
        id: `pur_${bill.id}`,
        date: bill.date,
        txnNumber: bill.purchaseNumber,
        type: 'Purchase Bill',
        category: 'Purchases',
        description: mat?.name || 'Raw Material Purchase',
        quantity: formatNumber(bill.quantity, bill.unit === 'TON' ? 2 : 0),
        unit: bill.unit,
        rate: `${formatINR(bill.rate)} (${bill.rateUnit})`,
        totalAmount: bill.finalAmount,
        paidReceivedAmount: fin.settledAmount,
        pendingAmount: fin.pendingAmount,
        paymentStatus: fin.status,
        challanNumber: bill.challanNumber || '-',
        vehicleNumber: bill.vehicleNumber || '-',
      });
    }

    // Customer Payments
    for (const pay of state.customerPayments.filter((p) => p.partyId === party.id)) {
      list.push({
        id: `cp_${pay.id}`,
        date: pay.date,
        txnNumber: pay.receiptNumber,
        type: pay.isAdvance ? 'Customer Advance' : 'Customer Payment',
        category: 'Customer Payments',
        description: `${pay.paymentMode}${pay.referenceNumber ? ` • Ref: ${pay.referenceNumber}` : ''}`,
        quantity: '-',
        unit: '-',
        rate: '-',
        totalAmount: pay.amount,
        paidReceivedAmount: pay.amount,
        pendingAmount: 0,
        paymentStatus: 'Paid',
        challanNumber: '-',
        vehicleNumber: '-',
      });
    }

    // Supplier Payments
    for (const pay of state.supplierPayments.filter((p) => p.partyId === party.id)) {
      list.push({
        id: `sp_${pay.id}`,
        date: pay.date,
        txnNumber: pay.paymentNumber,
        type: pay.isAdvance ? 'Supplier Advance' : 'Supplier Payment',
        category: 'Supplier Payments',
        description: `${pay.paymentMode}${pay.referenceNumber ? ` • Ref: ${pay.referenceNumber}` : ''}`,
        quantity: '-',
        unit: '-',
        rate: '-',
        totalAmount: pay.amount,
        paidReceivedAmount: pay.amount,
        pendingAmount: 0,
        paymentStatus: 'Paid',
        challanNumber: '-',
        vehicleNumber: '-',
      });
    }

    // Credit & Debit Notes
    for (const adj of state.adjustments.filter((a) => a.partyId === party.id)) {
      list.push({
        id: `adj_${adj.id}`,
        date: adj.date,
        txnNumber: adj.adjustmentNumber,
        type: adj.type,
        category: adj.type === 'Credit Note' ? 'Credit Notes' : 'Debit Notes',
        description: adj.reason,
        quantity: '-',
        unit: '-',
        rate: '-',
        totalAmount: adj.amount,
        paidReceivedAmount: adj.amount,
        pendingAmount: 0,
        paymentStatus: 'Settled',
        challanNumber: '-',
        vehicleNumber: '-',
      });
    }

    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [party, state]);

  const filteredTxns = useMemo(() => {
    return transactions.filter((t) => {
      if (activeTab !== 'All') {
        if (activeTab === 'Adjustments') {
          if (t.category !== 'Credit Notes' && t.category !== 'Debit Notes') return false;
        } else if (t.category !== activeTab) {
          return false;
        }
      }
      if (statusFilter !== 'All' && t.paymentStatus !== statusFilter) return false;
      return true;
    });
  }, [transactions, activeTab, statusFilter]);

  if (!party || !summary) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center border border-slate-200">
        <p className="text-lg font-bold text-slate-800">Party not found</p>
        <button
          onClick={() => navigate('/parties')}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold"
        >
          Back to Parties
        </button>
      </div>
    );
  }

  const columns: Column<UnifiedTxnRow>[] = [
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    {
      key: 'num',
      header: 'Txn No.',
      sortValue: (r) => r.txnNumber,
      render: (r) => <span className="font-mono text-xs font-bold text-slate-800">{r.txnNumber}</span>,
    },
    { key: 'type', header: 'Type', sortValue: (r) => r.type, render: (r) => <StatusBadge status={r.type} /> },
    { key: 'desc', header: 'Description', render: (r) => <span className="text-xs font-medium">{r.description}</span> },
    {
      key: 'qty',
      header: 'Qty / Unit',
      align: 'right',
      render: (r) => (r.quantity === '-' ? '—' : `${r.quantity} ${r.unit}`),
    },
    { key: 'rate', header: 'Rate', align: 'right', render: (r) => <span className="text-xs">{r.rate}</span> },
    {
      key: 'total',
      header: 'Total Amt',
      align: 'right',
      sortValue: (r) => r.totalAmount,
      render: (r) => <span className="font-bold text-slate-900">{formatINR(r.totalAmount)}</span>,
    },
    {
      key: 'paid',
      header: 'Paid / Recv',
      align: 'right',
      sortValue: (r) => r.paidReceivedAmount,
      render: (r) => <span className="text-emerald-700 font-medium">{formatINR(r.paidReceivedAmount)}</span>,
    },
    {
      key: 'pending',
      header: 'Pending',
      align: 'right',
      sortValue: (r) => r.pendingAmount,
      render: (r) => (
        <span className={`font-semibold ${r.pendingAmount > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
          {formatINR(r.pendingAmount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.paymentStatus,
      render: (r) => <StatusBadge status={r.paymentStatus} />,
    },
    {
      key: 'challan',
      header: 'Challan / Vehicle',
      render: (r) => (
        <div className="text-[11px] text-slate-500">
          <p>{r.challanNumber}</p>
          <p>{r.vehicleNumber}</p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            onClick={() => navigate('/parties')}
            className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">{party.partyName}</h1>
              <StatusBadge status={party.type} size="md" />
              <StatusBadge status={party.status} size="md" />
              {party.isSampleData && (
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-blue-50 text-blue-600 border border-blue-200">
                  SAMPLE DATA
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-1.5">
              <span className="font-mono font-semibold text-slate-700">{party.partyCode}</span>
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" />
                {company ? company.name : 'Other / No Company'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" />
                {party.mobile} ({party.contactPerson})
              </span>
              {party.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" />
                  {party.email}
                </span>
              )}
              {party.gstNumber && <span className="font-mono">GSTIN: {party.gstNumber}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setEditPartyOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Pencil className="w-3.5 h-3.5" /> Edit Party
          </button>
          <button
            onClick={() => setPayModal('CustomerReceipt')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" /> Record Customer Payment
          </button>
          <button
            onClick={() => setPayModal('SupplierPayment')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
          >
            <ArrowUpRight className="w-3.5 h-3.5" /> Record Supplier Payment
          </button>
          <button
            onClick={() => setStatementOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5" /> Download Party Statement
          </button>
        </div>
      </div>

      {/* 7 Financial Summary Cards */}
      <div className="no-print grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: '1. Total Sales', val: formatINR(summary.totalSales), cls: 'text-slate-900' },
          { label: '2. Total Purchase', val: formatINR(summary.totalPurchases), cls: 'text-slate-900' },
          { label: '3. Total Receivable', val: formatINR(summary.outstandingReceivable), cls: 'text-emerald-700' },
          { label: '4. Total Payable', val: formatINR(summary.outstandingPayable), cls: 'text-rose-600' },
          { label: '5. Payments Received', val: formatINR(summary.totalPaymentsReceived), cls: 'text-blue-700' },
          { label: '6. Payments Made', val: formatINR(summary.totalPaymentsMade), cls: 'text-indigo-700' },
          {
            label: '7. Net Party Balance',
            val:
              summary.netBalance > 0
                ? `+${formatINR(summary.netBalance)}`
                : formatINR(summary.netBalance),
            cls:
              summary.netBalance > 0
                ? 'text-emerald-700'
                : summary.netBalance < 0
                ? 'text-rose-600'
                : 'text-slate-700',
          },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{card.label}</p>
            <p className={`text-lg font-extrabold mt-1 tabular-nums ${card.cls}`}>{card.val}</p>
          </div>
        ))}
      </div>

      {/* Strict Separate Account Visual UI (Screenshot-inspired Dark + Light Cards) */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* RECEIVABLE ACCOUNT */}
        <div className="bg-white rounded-3xl p-5 border border-emerald-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                RECEIVABLE ACCOUNT
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                Customer Ledger
              </span>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-3 tabular-nums">
              {formatINR(summary.outstandingReceivable)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Pending Receivable Amount</p>
            <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Sales Invoices</span>
                <span className="font-semibold text-slate-800">{formatINR(summary.totalSales)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payments Received</span>
                <span className="font-semibold text-emerald-700">- {formatINR(summary.totalPaymentsReceived)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Valid Credit Notes</span>
                <span className="font-semibold text-emerald-700">- {formatINR(summary.totalCreditNotes)}</span>
              </div>
              {summary.customerAdvanceBalance > 0 && (
                <div className="flex justify-between text-blue-700 font-semibold">
                  <span>Unadjusted Advance Credit</span>
                  <span>{formatINR(summary.customerAdvanceBalance)}</span>
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setActiveTab('Sales')}
              className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
            >
              View Receivable Ledger
            </button>
            <button
              onClick={() => setPayModal('CustomerReceipt')}
              className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white"
            >
              Record Receipt
            </button>
          </div>
        </div>

        {/* PAYABLE ACCOUNT */}
        <div className="bg-white rounded-3xl p-5 border border-rose-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-rose-700">
                PAYABLE ACCOUNT
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700">
                Supplier Ledger
              </span>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-3 tabular-nums">
              {formatINR(summary.outstandingPayable)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Pending Payable Amount</p>
            <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Purchase Bills</span>
                <span className="font-semibold text-slate-800">{formatINR(summary.totalPurchases)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payments Made</span>
                <span className="font-semibold text-rose-700">- {formatINR(summary.totalPaymentsMade)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Valid Debit Notes</span>
                <span className="font-semibold text-rose-700">- {formatINR(summary.totalDebitNotes)}</span>
              </div>
              {summary.supplierAdvanceBalance > 0 && (
                <div className="flex justify-between text-blue-700 font-semibold">
                  <span>Unadjusted Advance Paid</span>
                  <span>{formatINR(summary.supplierAdvanceBalance)}</span>
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setActiveTab('Purchases')}
              className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
            >
              View Payable Ledger
            </button>
            <button
              onClick={() => setPayModal('SupplierPayment')}
              className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white"
            >
              Record Payment
            </button>
          </div>
        </div>

        {/* NET POSITION (Dark Slate Contrast Panel inspired by UI Reference) */}
        <div className="bg-[#111827] text-white rounded-3xl p-5 border border-slate-800 shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
                <Scale className="w-4 h-4" /> NET POSITION
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-slate-200">
                {summary.balanceDirection}
              </span>
            </div>
            <p
              className={`text-3xl font-extrabold mt-3 tabular-nums ${
                summary.netBalance > 0
                  ? 'text-emerald-400'
                  : summary.netBalance < 0
                  ? 'text-rose-400'
                  : 'text-slate-200'
              }`}
            >
              {summary.netBalance > 0 ? `+${formatINR(summary.netBalance)}` : formatINR(summary.netBalance)}
            </p>
            <p className="text-xs font-semibold text-slate-300 mt-1">
              {summary.netBalance !== 0
                ? `${formatINR(Math.abs(summary.netBalance))} ${summary.netLabel}`
                : summary.netLabel}
            </p>
            <div className="mt-4 p-3 rounded-2xl bg-slate-800/70 text-[11px] text-slate-300 space-y-1">
              <p className="font-semibold text-white">Strict Account Separation Rule:</p>
              <p>
                Receivable ({formatINR(summary.outstandingReceivable)}) and Payable (
                {formatINR(summary.outstandingPayable)}) are always maintained separately and never auto-offset.
              </p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Last Transaction Date</span>
            <span className="font-semibold text-white">
              {summary.lastTransactionDate ? formatDate(summary.lastTransactionDate) : 'No transactions'}
            </span>
          </div>
        </div>
      </div>

      {/* Multiple Addresses Section */}
      <div className="no-print bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-600" />
              Party Addresses ({addresses.length})
            </h2>
            <p className="text-xs text-slate-500">
              Registered delivery sites & billing addresses. Only these addresses appear during outward dispatch.
            </p>
          </div>
          <button
            onClick={openNewAddress}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Add Address
          </button>
        </div>

        {addresses.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No addresses added yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className={`p-4 rounded-2xl border transition-all ${
                  addr.isDefault ? 'border-blue-300 bg-blue-50/30' : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">{addr.addressName}</p>
                      {addr.isDefault && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{addr.fullAddress}</p>
                    <p className="text-xs text-slate-500">
                      {addr.city}, {addr.state} - {addr.pinCode}
                    </p>
                    <p className="text-xs text-slate-600 mt-2">
                      Contact: <span className="font-semibold">{addr.contactPerson}</span> ({addr.contactNumber})
                    </p>
                    {addr.deliveryInstructions && (
                      <p className="text-[11px] text-amber-700 mt-1">Note: {addr.deliveryInstructions}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-slate-200/70">
                  {!addr.isDefault && (
                    <button
                      onClick={() => setDefaultAddress(party.id, addr.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      <Star className="w-3 h-3" /> Set Default
                    </button>
                  )}
                  <button
                    onClick={() => openEditAddress(addr)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 ml-auto"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  <button
                    onClick={() =>
                      requestConfirm({
                        title: 'Delete Address',
                        message: `Remove "${addr.addressName}"?`,
                        confirmLabel: 'Remove',
                        danger: true,
                        onConfirm: () => deleteAddress(addr.id),
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Party Transaction History */}
      <div className="no-print space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            Party Transaction History
          </h2>
          <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-2xl border border-slate-200">
            {(
              [
                'All',
                'Sales',
                'Purchases',
                'Customer Payments',
                'Supplier Payments',
                'Credit Notes',
                'Debit Notes',
                'Adjustments',
              ] as HistoryTab[]
            ).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === tab ? 'bg-[#111827] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          data={filteredTxns}
          columns={columns}
          keyField={(r) => r.id}
          dateAccessor={(r) => r.date}
          searchPlaceholder="Search txn no, description, challan, vehicle..."
          searchFilter={(r, q) =>
            r.txnNumber.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.challanNumber.toLowerCase().includes(q) ||
            r.vehicleNumber.toLowerCase().includes(q)
          }
          filters={
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
            >
              <option value="All">All Payment Status</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Overdue">Overdue</option>
              <option value="Settled">Settled</option>
            </select>
          }
        />
      </div>

      {/* Edit Party Modal */}
      <PartyFormModal open={editPartyOpen} onClose={() => setEditPartyOpen(false)} editingParty={party} />

      {/* Record Payment Modal */}
      {payModal && (
        <PaymentModal
          open={Boolean(payModal)}
          onClose={() => setPayModal(null)}
          direction={payModal}
          presetPartyId={party.id}
        />
      )}

      {/* Address Modal */}
      <Modal
        open={addrModalOpen}
        onClose={() => setAddrModalOpen(false)}
        title={editingAddr ? 'Edit Address' : 'Add Party Address'}
        maxWidth="lg"
      >
        <form onSubmit={saveAddress} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Address Name / Site Label *</label>
              <input
                required
                value={addrName}
                onChange={(e) => setAddrName(e.target.value)}
                placeholder="e.g. Vesu Skyview Site"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Full Address *</label>
              <input
                required
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">City *</label>
              <input
                required
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">State *</label>
              <input
                required
                value={addrState}
                onChange={(e) => setAddrState(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">PIN Code</label>
              <input
                value={addrPin}
                onChange={(e) => setAddrPin(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Site Contact Person</label>
              <input
                value={addrContact}
                onChange={(e) => setAddrContact(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Number</label>
              <input
                value={addrPhone}
                onChange={(e) => setAddrPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Delivery Instructions</label>
              <input
                value={addrInstr}
                onChange={(e) => setAddrInstr(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={addrDefault}
              onChange={(e) => setAddrDefault(e.target.checked)}
              className="rounded border-slate-300"
            />
            Set as Default Address
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setAddrModalOpen(false)}
              className="px-4 py-2 text-sm bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl">
              Save Address
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Party Account Statement Modal */}
      {statementOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-900/60 overflow-y-auto p-4 print:p-0 print:bg-white print:static">
          <div className="max-w-4xl mx-auto bg-white rounded-3xl p-8 shadow-2xl print-container">
            <div className="no-print flex items-center justify-between pb-4 mb-6 border-b border-slate-200">
              <h3 className="text-lg font-bold text-slate-900">Party Account Statement Preview</h3>
              <div className="flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
                >
                  <Printer className="w-4 h-4" /> Print / Save PDF
                </button>
                <button
                  onClick={() => setStatementOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Statement Header */}
            <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">{state.settings.businessName}</h1>
                <p className="text-xs text-slate-600">
                  {state.settings.factoryAddress}, {state.settings.city}, {state.settings.state} -{' '}
                  {state.settings.pinCode}
                </p>
                <p className="text-xs text-slate-600">
                  GSTIN: {state.settings.gstin} | Phone: {state.settings.phone}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-extrabold uppercase tracking-wider text-blue-700">
                  PARTY ACCOUNT STATEMENT
                </p>
                <p className="text-xs text-slate-600">Generated: {formatDate(new Date().toISOString().slice(0, 10))}</p>
                <p className="text-xs text-slate-600">Financial Year: {state.settings.financialYear}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 my-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <p className="font-bold text-slate-500 uppercase">Party Details</p>
                <p className="text-sm font-bold text-slate-900 mt-1">{party.partyName}</p>
                <p>{company ? company.name : 'Other / No Company'}</p>
                <p>
                  {party.city}, {party.state} {party.pinCode}
                </p>
                <p>Mobile: {party.mobile}</p>
                {party.gstNumber && <p>GSTIN: {party.gstNumber}</p>}
              </div>
              <div className="space-y-1">
                <p className="font-bold text-slate-500 uppercase">Account Position (Strictly Separate)</p>
                <div className="flex justify-between">
                  <span>Outstanding Receivable:</span>
                  <span className="font-bold text-emerald-700">{formatINR(summary.outstandingReceivable)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Outstanding Payable:</span>
                  <span className="font-bold text-rose-600">{formatINR(summary.outstandingPayable)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-300 font-bold">
                  <span>Net Position ({summary.balanceDirection}):</span>
                  <span>{formatINR(summary.netBalance)}</span>
                </div>
              </div>
            </div>

            <table className="w-full text-xs border-collapse border border-slate-300 mt-4">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Date</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Txn No.</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Type</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Description</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">Amount</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">Paid/Recv</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">Pending</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="border border-slate-300 px-2 py-1.5">{formatDate(t.date)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono">{t.txnNumber}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{t.type}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{t.description}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{formatINR(t.totalAmount)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">
                      {formatINR(t.paidReceivedAmount)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{formatINR(t.pendingAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-8 flex justify-between text-xs text-slate-500 pt-4 border-t border-slate-200">
              <span>Computer generated statement from {state.settings.businessName}</span>
              <span className="font-semibold text-slate-800">Authorized Signatory</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
