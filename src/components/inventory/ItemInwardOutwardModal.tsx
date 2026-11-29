import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useERP } from '../../context/ERPContext';
import {
  PartyType,
  PaymentMode,
  VehicleType,
  WeightUnit,
} from '../../types/erp';
import {
  formatDate,
  formatINR,
  formatNumber,
  getFinancialYear,
  getTodayISO,
} from '../../utils/format';
import { Modal } from '../ui/Modal';
import { PartyFormModal } from '../parties/PartyFormModal';
import { PaymentModeSelector } from '../ui/PaymentModeSelector';

interface TripExpenseRow {
  id: string;
  expenseDetail: string;
  amount: number;
  remark: string;
  partyName: string;
  paymentMode: PaymentMode;
}

interface ItemInwardOutwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  // If editing an existing transaction:
  editTripNo?: number;
  editInwardId?: string;
  editOutwardId?: string;
}

export const ItemInwardOutwardModal: React.FC<ItemInwardOutwardModalProps> = ({
  isOpen,
  onClose,
  editTripNo,
  editInwardId,
  editOutwardId,
}) => {
  const {
    state,
    saveUnifiedItemInwardOutward,
    deleteUnifiedTrip,
    addRawMaterial,
    addProduct,
    addVehicle,
  } = useERP();

  // ---------------- HEADER / TRIP DETAILS ----------------
  const currentFyShort = useMemo(() => {
    const fy = state.settings.financialYear || getFinancialYear(getTodayISO());
    return fy.replace('FY ', '').slice(2); // e.g. "26-27"
  }, [state.settings.financialYear]);

  const [bookNo, setBookNo] = useState<string>(currentFyShort || '26-27');
  const [tripNo, setTripNo] = useState<number>(788);
  const [inwardSlipNo, setInwardSlipNo] = useState<string>('');
  const [gadiNum, setGadiNum] = useState<string>('');
  const [vehicleId, setVehicleId] = useState<string>('');
  const [driverName, setDriverName] = useState<string>('');

  // ---------------- ITEM INWARD SECTION ----------------
  const [inwPartyId, setInwPartyId] = useState<string>('');
  const [inwDate, setInwDate] = useState<string>(getTodayISO());
  const [inwRawMaterialId, setInwRawMaterialId] = useState<string>('');
  const [inwUnit, setInwUnit] = useState<WeightUnit>('TON');
  const [inwQnty, setInwQnty] = useState<string>('');
  const [inwRate, setInwRate] = useState<string>('');
  const [inwLoading, setInwLoading] = useState<string>('0');
  const [inwPaymentMode, setInwPaymentMode] = useState<PaymentMode>('Bank Transfer');

  // Computed Inward Total
  const inwTotal = useMemo(() => {
    const q = Number(inwQnty) || 0;
    const r = Number(inwRate) || 0;
    const load = Number(inwLoading) || 0;
    if (q <= 0 || r <= 0) return load > 0 ? load : 0;
    const itemSub = inwUnit === 'TON' ? q * r : (q / 1000) * r;
    return Math.round((itemSub + load) * 100) / 100;
  }, [inwQnty, inwRate, inwLoading, inwUnit]);

  // ---------------- TIP EXPENSES SECTION & RIGHT TABLE ----------------
  const [expensesList, setExpensesList] = useState<TripExpenseRow[]>([]);
  const [expCategory, setExpCategory] = useState<string>('Diesel');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expRemark, setExpRemark] = useState<string>('');
  const [expPartyName, setExpPartyName] = useState<string>('');
  const [expPaymentMode, setExpPaymentMode] = useState<PaymentMode>('Cash');

  const totalTripExpenses = useMemo(() => {
    return expensesList.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [expensesList]);

  // ---------------- ITEM OUTWARD SECTION ----------------
  const [outPartyId, setOutPartyId] = useState<string>('');
  const [outDate, setOutDate] = useState<string>(getTodayISO());
  const [outSlipNo, setOutSlipNo] = useState<string>('');
  const [outProductId, setOutProductId] = useState<string>('');
  const [outQuantity, setOutQuantity] = useState<string>('');
  const [outUnit, setOutUnit] = useState<string>('PCS');
  const [outRate, setOutRate] = useState<string>('8');
  const [outPaymentMode, setOutPaymentMode] = useState<PaymentMode>('Bank Transfer');
  const [outRemark, setOutRemark] = useState<string>('');

  // Computed Outward Total
  const outTotalAmt = useMemo(() => {
    const q = Number(outQuantity) || 0;
    const r = Number(outRate) || 0;
    return Math.round(q * r * 100) / 100;
  }, [outQuantity, outRate]);

  // ---------------- POPUP / MODAL DRAWER STATES ----------------
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [partyModalType, setPartyModalType] = useState<PartyType>('Supplier');

  const [quickRmOpen, setQuickRmOpen] = useState(false);
  const [quickRmName, setQuickRmName] = useState('');
  const [quickRmCat, setQuickRmCat] = useState('Clay & Soil');
  const [quickRmUnit, setQuickRmUnit] = useState<WeightUnit>('TON');
  const [quickRmRate, setQuickRmRate] = useState(900);

  const [quickProdOpen, setQuickProdOpen] = useState(false);
  const [quickProdName, setQuickProdName] = useState('');
  const [quickProdCat, setQuickProdCat] = useState('Flyash Bricks');
  const [quickProdUnit, setQuickProdUnit] = useState('PCS');
  const [quickProdRate, setQuickProdRate] = useState(8);

  const [quickVehOpen, setQuickVehOpen] = useState(false);
  const [quickVehNum, setQuickVehNum] = useState('');
  const [quickVehType, setQuickVehType] = useState<VehicleType>('Own');
  const [quickVehOwner, setQuickVehOwner] = useState('');

  // Form container ref for Enter / Esc keyboard navigation
  const formRef = useRef<HTMLDivElement>(null);

  // ---------------- INITIALIZE & POPULATE DATA ----------------
  useEffect(() => {
    if (!isOpen) return;

    if (editTripNo || editInwardId || editOutwardId) {
      // Find matching transactions
      const inward = editInwardId
        ? state.inwardTransactions.find((i) => i.id === editInwardId)
        : editTripNo
        ? state.inwardTransactions.find((i) => i.tripNo === editTripNo)
        : undefined;

      const outward = editOutwardId
        ? state.outwardTransactions.find((o) => o.id === editOutwardId)
        : editTripNo
        ? state.outwardTransactions.find((o) => o.tripNo === editTripNo)
        : undefined;

      const tNo = inward?.tripNo || outward?.tripNo || editTripNo || 788;
      setTripNo(tNo);
      setBookNo(inward?.bookNo || outward?.bookNo || currentFyShort || '26-27');
      setInwardSlipNo(inward?.inwardSlipNo || inward?.challanNumber || '');
      setOutSlipNo(outward?.outwardSlipNo || outward?.challanNumber || '');

      const vNum = inward?.vehicleNumber || outward?.vehicleNumber || '';
      setGadiNum(vNum);
      const vMatch = state.vehicles.find((v) => v.vehicleNumber.toLowerCase() === vNum.toLowerCase());
      setVehicleId(vMatch?.id || inward?.vehicleId || outward?.vehicleId || '');
      setDriverName(inward?.driverName || outward?.driverName || '');

      // Inward populate
      if (inward) {
        setInwPartyId(inward.partyId);
        setInwDate(inward.date);
        setInwRawMaterialId(inward.rawMaterialId);
        setInwUnit(inward.unit);
        setInwQnty(String(inward.quantity));
        setInwRate(String(inward.purchaseRate));
        setInwLoading(String(inward.loadingCharges || inward.freightCharges || 0));
        const bill = state.purchaseBills.find((b) => b.inwardTransactionId === inward.id);
        const pmt = state.supplierPayments.find((p) => p.partyId === inward.partyId && p.date === inward.date);
        setInwPaymentMode(pmt?.paymentMode || 'Bank Transfer');
      } else {
        setInwPartyId('');
        setInwDate(getTodayISO());
        setInwRawMaterialId('');
        setInwQnty('');
        setInwRate('');
        setInwLoading('0');
      }

      // Outward populate
      if (outward) {
        setOutPartyId(outward.partyId);
        setOutDate(outward.date);
        setOutProductId(outward.productId);
        setOutQuantity(String(outward.quantity));
        setOutUnit(outward.unit || 'PCS');
        setOutRate(String(outward.sellingRate));
        setOutRemark(outward.remarks || '');
        const pmt = state.customerPayments.find((p) => p.partyId === outward.partyId && p.date === outward.date);
        setOutPaymentMode(pmt?.paymentMode || 'Bank Transfer');
      } else {
        setOutPartyId('');
        setOutDate(getTodayISO());
        setOutProductId('');
        setOutQuantity('');
        setOutRate('8');
        setOutRemark('');
      }

      // Populate Expenses
      const tripVoucher = state.tripVouchers.find((t) => t.tripNo === tNo);
      if (tripVoucher && tripVoucher.expenses.length > 0) {
        setExpensesList(tripVoucher.expenses);
      } else {
        // Collect linked vehicle expenses
        const linked = state.vehicleExpenses.filter(
          (e) => e.description.includes(`Trip #${tNo}`) || (vMatch && e.vehicleId === vMatch.id && e.date === (inward?.date || outward?.date))
        );
        if (linked.length > 0) {
          setExpensesList(
            linked.map((e, idx) => ({
              id: e.id || `exp-${idx}`,
              expenseDetail: e.category,
              amount: e.amount,
              remark: e.remarks || '',
              partyName: e.remarks?.split('Party: ')?.[1]?.split(' |')?.[0] || '',
              paymentMode: 'Cash',
            }))
          );
        } else {
          setExpensesList([]);
        }
      }
    } else {
      // New Entry Defaults
      const maxInwTrip = Math.max(0, ...state.inwardTransactions.map((i) => i.tripNo || 0));
      const maxOutTrip = Math.max(0, ...state.outwardTransactions.map((o) => o.tripNo || 0));
      const maxVoucherTrip = Math.max(0, ...state.tripVouchers.map((v) => v.tripNo || 0));
      const nextNo = Math.max(788, maxInwTrip + 1, maxOutTrip + 1, maxVoucherTrip + 1);

      setTripNo(nextNo);
      setBookNo(currentFyShort || '26-27');
      setInwardSlipNo('');
      setOutSlipNo('');
      setGadiNum(state.vehicles[0]?.vehicleNumber || '');
      setVehicleId(state.vehicles[0]?.id || '');
      setDriverName(state.settings.defaultDeliveryPerson || '');

      setInwPartyId('');
      setInwDate(getTodayISO());
      setInwRawMaterialId(state.rawMaterials[0]?.id || '');
      setInwUnit('TON');
      setInwQnty('');
      setInwRate(state.rawMaterials[0]?.defaultRatePerTon ? String(state.rawMaterials[0].defaultRatePerTon) : '900');
      setInwLoading('0');
      setInwPaymentMode('Bank Transfer');

      setExpensesList([]);
      setExpCategory('Diesel');
      setExpAmount('');
      setExpRemark('');
      setExpPartyName('');
      setExpPaymentMode('Cash');

      setOutPartyId('');
      setOutDate(getTodayISO());
      setOutProductId(state.products[0]?.id || '');
      setOutQuantity('');
      setOutUnit(state.products[0]?.unit || 'PCS');
      setOutRate(state.products[0]?.defaultSellingRate ? String(state.products[0].defaultSellingRate) : '8');
      setOutPaymentMode('Bank Transfer');
      setOutRemark('');
    }
  }, [isOpen, editTripNo, editInwardId, editOutwardId, state, currentFyShort]);

  // ---------------- LISTS & MEMOS ----------------
  const suppliers = useMemo(
    () => state.parties.filter((p) => p.type === 'Supplier' || p.type === 'Both'),
    [state.parties]
  );
  const customers = useMemo(
    () => state.parties.filter((p) => p.type === 'Customer' || p.type === 'Both'),
    [state.parties]
  );

  // Sync unit when raw material changes
  const handleRawMaterialChange = (rmId: string) => {
    setInwRawMaterialId(rmId);
    const rm = state.rawMaterials.find((r) => r.id === rmId);
    if (rm) {
      setInwUnit(rm.preferredUnit || 'TON');
      if (rm.defaultRatePerTon) setInwRate(String(rm.defaultRatePerTon));
    }
  };

  // Sync unit & default rate when product changes
  const handleProductChange = (pId: string) => {
    setOutProductId(pId);
    const pr = state.products.find((p) => p.id === pId);
    if (pr) {
      setOutUnit(pr.unit || 'PCS');
      if (pr.defaultSellingRate) setOutRate(String(pr.defaultSellingRate));
    }
  };

  // Sync vehicle selection
  const handleVehicleChange = (vNum: string) => {
    setGadiNum(vNum);
    const vMatch = state.vehicles.find((v) => v.vehicleNumber.toLowerCase() === vNum.toLowerCase());
    if (vMatch) {
      setVehicleId(vMatch.id);
    }
  };

  // ---------------- EXPENSES MANAGEMENT ----------------
  const handleAddExpense = () => {
    const amt = Number(expAmount) || 0;
    if (amt <= 0) return;
    const newRow: TripExpenseRow = {
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      expenseDetail: expCategory,
      amount: amt,
      remark: expRemark.trim(),
      partyName: expPartyName.trim(),
      paymentMode: expPaymentMode,
    };
    setExpensesList((prev) => [...prev, newRow]);
    // Reset entry inputs
    setExpAmount('');
    setExpRemark('');
    setExpPartyName('');
  };

  const handleRemoveExpense = (id: string) => {
    setExpensesList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCancelExpense = () => {
    setExpAmount('');
    setExpRemark('');
    setExpPartyName('');
  };

  // ---------------- KEYBOARD NAVIGATION (Enter = next, Esc = prev) ----------------
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      const target = e.target as HTMLElement;
      if (target.tagName === 'BUTTON' || target.tagName === 'TEXTAREA') return;
      e.preventDefault();

      if (!formRef.current) return;
      const focusable = Array.from(
        formRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled])'
        )
      );
      const currentIndex = focusable.indexOf(target);
      if (currentIndex !== -1 && currentIndex < focusable.length - 1) {
        focusable[currentIndex + 1].focus();
      }
    } else if (e.key === 'Escape') {
      const target = e.target as HTMLElement;
      if (!formRef.current) return;
      const focusable = Array.from(
        formRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled])'
        )
      );
      const currentIndex = focusable.indexOf(target);
      if (currentIndex > 0) {
        e.preventDefault();
        focusable[currentIndex - 1].focus();
      } else {
        onClose();
      }
    }
  };

  // ---------------- SAVE SUBMISSION ----------------
  const handleSave = () => {
    const hasInw = Boolean(inwPartyId && inwRawMaterialId && Number(inwQnty) > 0);
    const hasOut = Boolean(outPartyId && outProductId && Number(outQuantity) > 0);

    if (!hasInw && !hasOut && expensesList.length === 0) {
      alert('Please fill at least Item Inward, Item Outward, or Trip Expenses before saving.');
      return;
    }

    const payload = {
      bookNo: bookNo.trim() || currentFyShort || '26-27',
      tripNo: Number(tripNo) || 788,
      gadiNum: gadiNum.trim(),
      vehicleId: vehicleId || null,
      driverName: driverName.trim(),
      inwardSlipNo: inwardSlipNo.trim(),
      outwardSlipNo: outSlipNo.trim(),

      hasInward: hasInw,
      inwardPartyId: inwPartyId,
      inwardDate: inwDate,
      inwardRawMaterialId: inwRawMaterialId,
      inwardUnit: inwUnit,
      inwardQuantity: Number(inwQnty) || 0,
      inwardPurchaseRate: Number(inwRate) || 0,
      inwardLoading: Number(inwLoading) || 0,
      inwardPaymentMode: inwPaymentMode,
      inwardExistingId: editInwardId,

      expenses: expensesList,

      hasOutward: hasOut,
      outwardPartyId: outPartyId,
      outwardDate: outDate,
      outwardProductId: outProductId,
      outwardQuantity: Number(outQuantity) || 0,
      outwardUnit: outUnit,
      outwardSellingRate: Number(outRate) || 0,
      outwardPaymentMode: outPaymentMode,
      outwardRemarks: outRemark.trim(),
      outwardExistingId: editOutwardId,
    };

    const ok = saveUnifiedItemInwardOutward(payload);
    if (ok) {
      onClose();
    }
  };

  const handleDelete = () => {
    if (!editTripNo && !editInwardId && !editOutwardId) return;
    if (window.confirm(`Are you sure you want to delete Trip #${tripNo}? This will delete linked inward/outward and trip expenses.`)) {
      deleteUnifiedTrip(tripNo, editInwardId, editOutwardId);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
        <div
          ref={formRef}
          onKeyDown={handleKeyDown}
          className="relative w-full max-w-6xl bg-white rounded-lg shadow-2xl border border-slate-300 overflow-hidden text-slate-800 text-xs sm:text-sm font-sans animate-in fade-in zoom-in-95 duration-150"
        >
          {/* ---------------- TITLE TOOLBAR ---------------- */}
          <div className="bg-gradient-to-r from-sky-700 via-sky-800 to-sky-900 text-white px-4 py-2.5 flex items-center justify-between shadow-xs select-none">
            <div className="flex items-center space-x-2">
              <span className="text-base sm:text-lg font-bold tracking-wide">Item Inward-Outward</span>
              <span className="text-xs bg-sky-600/80 text-sky-100 px-2 py-0.5 rounded font-mono font-medium">
                Voucher Trip #{tripNo}
              </span>
            </div>
            <button
              onClick={onClose}
              className="text-sky-200 hover:text-white hover:bg-sky-700/60 p-1 rounded transition-colors text-base font-bold leading-none"
              title="Close (Exit)"
            >
              ✕
            </button>
          </div>

          <div className="p-3 sm:p-5 space-y-3.5 bg-slate-50/50">
            {/* ---------------- TOP HEADER / TRIP PANEL & EXPENSES PREVIEW ---------------- */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Trip Info Left Side (7 cols) */}
              <div className="lg:col-span-7 bg-white p-3 rounded border border-slate-200 shadow-2xs space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Book No :</label>
                    <input
                      type="text"
                      value={bookNo}
                      onChange={(e) => setBookNo(e.target.value)}
                      placeholder="e.g. 26-27"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 font-medium focus:bg-white focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Tip No :</label>
                    <input
                      type="number"
                      value={tripNo}
                      onChange={(e) => setTripNo(Number(e.target.value) || 0)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 font-bold focus:bg-white focus:ring-1 focus:ring-sky-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Inward Slip No :</label>
                    <input
                      type="text"
                      value={inwardSlipNo}
                      onChange={(e) => setInwardSlipNo(e.target.value)}
                      placeholder="Slip no."
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 focus:bg-white focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-slate-600 font-semibold">Gadi Num :</label>
                      <button
                        type="button"
                        onClick={() => setQuickVehOpen(true)}
                        className="text-[11px] text-sky-700 hover:text-sky-900 font-semibold hover:underline"
                      >
                        + Add Vehicle
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        list="gadi-num-list"
                        type="text"
                        value={gadiNum}
                        onChange={(e) => handleVehicleChange(e.target.value)}
                        placeholder="GJ-16-AV-4821"
                        className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 font-medium uppercase focus:bg-white focus:ring-1 focus:ring-sky-500"
                      />
                      <datalist id="gadi-num-list">
                        {state.vehicles.map((v) => (
                          <option key={v.id} value={v.vehicleNumber}>
                            {v.vehicleNumber} ({v.type})
                          </option>
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Driver Name :</label>
                    <input
                      type="text"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder="Driver name"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 focus:bg-white focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                </div>
              </div>

              {/* Right Side Trip Expenses Table (5 cols) */}
              <div className="lg:col-span-5 bg-white p-3 rounded border border-slate-200 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1 mb-1.5">
                    <span className="font-bold text-slate-700 text-xs uppercase tracking-wider">Trip Expenses Grid</span>
                    <span className="text-[11px] text-slate-500 font-medium">{expensesList.length} items</span>
                  </div>

                  <div className="max-h-24 overflow-y-auto border border-slate-200 rounded text-xs">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-100 text-slate-600 sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="py-1 px-2 font-semibold">Expenses</th>
                          <th className="py-1 px-2 font-semibold text-right">Amount</th>
                          <th className="py-1 px-2 font-semibold">Party</th>
                          <th className="py-1 px-2 font-semibold">Payment</th>
                          <th className="py-1 px-1 text-center w-6"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expensesList.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="text-center py-3 text-slate-400 italic">
                              No trip expenses added yet
                            </td>
                          </tr>
                        ) : (
                          expensesList.map((exp) => (
                            <tr key={exp.id} className="hover:bg-slate-50 group">
                              <td className="py-0.5 px-2 font-medium text-slate-700">{exp.expenseDetail}</td>
                              <td className="py-0.5 px-2 text-right font-mono font-medium text-slate-800">
                                {formatINR(exp.amount)}
                              </td>
                              <td className="py-0.5 px-2 text-slate-600 truncate max-w-[80px]" title={exp.partyName}>
                                {exp.partyName || '-'}
                              </td>
                              <td className="py-0.5 px-2 text-slate-500 text-[11px]">{exp.paymentMode}</td>
                              <td className="py-0.5 px-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveExpense(exp.id)}
                                  className="text-red-500 hover:text-red-700 opacity-60 group-hover:opacity-100 text-xs"
                                  title="Remove"
                                >
                                  ✕
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-200 mt-1">
                  <span className="font-bold text-slate-600 text-xs">Total :</span>
                  <span className="font-bold text-sm text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200 font-mono">
                    {formatINR(totalTripExpenses)}
                  </span>
                </div>
              </div>
            </div>

            {/* ---------------- SECTION 1: ITEM INWARD ---------------- */}
            <div className="bg-white rounded border border-sky-300/80 shadow-2xs overflow-hidden">
              <div className="bg-sky-100/70 border-b border-sky-200 px-3 py-1.5 flex items-center justify-between">
                <span className="font-bold text-sky-900 tracking-wide">Item Inward</span>
                <span className="text-[11px] text-sky-700 font-medium">Raw Material Purchase & Receipt</span>
              </div>

              <div className="p-3 space-y-2.5">
                {/* Row 1: Party & Date */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-8">
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-slate-600 font-semibold">Party Name (Supplier) :</label>
                      <button
                        type="button"
                        onClick={() => {
                          setPartyModalType('Supplier');
                          setPartyModalOpen(true);
                        }}
                        className="text-[11px] text-sky-700 hover:text-sky-900 font-semibold hover:underline"
                      >
                        + Add Supplier
                      </button>
                    </div>
                    <select
                      value={inwPartyId}
                      onChange={(e) => setInwPartyId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 font-medium focus:bg-white focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="">-- Select Supplier / Party --</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.partyName} {s.city ? `(${s.city})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-slate-600 font-semibold mb-0.5">Date :</label>
                    <input
                      type="date"
                      value={inwDate}
                      onChange={(e) => setInwDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 focus:bg-white focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                </div>

                {/* Row 2: Inward Fields Grid (Matching Screenshot) */}
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                  <div className="col-span-2 sm:col-span-2">
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-slate-600 font-semibold">Item Name</label>
                      <button
                        type="button"
                        onClick={() => setQuickRmOpen(true)}
                        className="text-[11px] text-sky-700 hover:text-sky-900 font-semibold hover:underline"
                      >
                        + Add
                      </button>
                    </div>
                    <select
                      value={inwRawMaterialId}
                      onChange={(e) => handleRawMaterialChange(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 font-medium focus:bg-white focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="">-- Select Raw Material --</option>
                      {state.rawMaterials.map((rm) => (
                        <option key={rm.id} value={rm.id}>
                          {rm.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Unit</label>
                    <select
                      value={inwUnit}
                      onChange={(e) => setInwUnit(e.target.value as WeightUnit)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 focus:bg-white focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="TON">TON</option>
                      <option value="KG">KG</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Qnty</label>
                    <input
                      type="number"
                      value={inwQnty}
                      onChange={(e) => setInwQnty(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 font-mono focus:bg-white focus:ring-1 focus:ring-sky-500 text-right"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Rate</label>
                    <input
                      type="number"
                      value={inwRate}
                      onChange={(e) => setInwRate(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 font-mono focus:bg-white focus:ring-1 focus:ring-sky-500 text-right"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Loading</label>
                    <input
                      type="number"
                      value={inwLoading}
                      onChange={(e) => setInwLoading(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 font-mono focus:bg-white focus:ring-1 focus:ring-sky-500 text-right"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Total</label>
                    <div className="w-full bg-slate-100 border border-slate-300 rounded px-2 py-1 text-slate-900 font-bold font-mono text-right truncate">
                      {formatINR(inwTotal)}
                    </div>
                  </div>
                </div>

                <div className="w-full sm:w-1/3">
                  <PaymentModeSelector
                    value={inwPaymentMode}
                    onChange={(m) => setInwPaymentMode(m as PaymentMode)}
                    label="Payment"
                  />
                </div>
              </div>
            </div>

            {/* ---------------- SECTION 2: TIP EXPENSES ENTRY ---------------- */}
            <div className="bg-white rounded border border-slate-300 shadow-2xs overflow-hidden">
              <div className="bg-slate-100 border-b border-slate-200 px-3 py-1 flex items-center justify-between">
                <span className="font-bold text-slate-700 tracking-wide">Tip Expenses</span>
                <span className="text-[11px] text-slate-500">Add trip cost: Fuel, Toll, Bhatta, Loading</span>
              </div>

              <div className="p-3">
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                  <div className="col-span-1 sm:col-span-1">
                    <label className="block text-slate-500 text-[11px] font-semibold mb-0.5">No</label>
                    <input
                      type="text"
                      readOnly
                      value={expensesList.length + 1}
                      className="w-full bg-slate-100 border border-slate-200 rounded px-2 py-1 text-center font-bold text-slate-600"
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-slate-600 text-xs font-semibold mb-0.5">Expenses Detail</label>
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 text-xs focus:bg-white focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="Diesel">Diesel</option>
                      <option value="Toll">Toll</option>
                      <option value="Driver Allowance">Driver Allowance / Bhatta</option>
                      <option value="Loading">Loading / Unloading</option>
                      <option value="RTO">Police / RTO</option>
                      <option value="Tyre">Tyre</option>
                      <option value="Maintenance">Maintenance / Repair</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-slate-600 text-xs font-semibold mb-0.5">Amount</label>
                    <input
                      type="number"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 font-mono text-xs text-right focus:bg-white focus:ring-1 focus:ring-sky-500"
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-slate-600 text-xs font-semibold mb-0.5">Remark</label>
                    <input
                      type="text"
                      value={expRemark}
                      onChange={(e) => setExpRemark(e.target.value)}
                      placeholder="Remark / note"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 text-xs focus:bg-white focus:ring-1 focus:ring-sky-500"
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-slate-600 text-xs font-semibold mb-0.5">Party Name</label>
                    <input
                      type="text"
                      value={expPartyName}
                      onChange={(e) => setExpPartyName(e.target.value)}
                      placeholder="Pump / Vendor"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 text-xs focus:bg-white focus:ring-1 focus:ring-sky-500"
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-1">
                    <label className="block text-slate-600 text-xs font-semibold mb-0.5">Payment</label>
                    <select
                      value={expPaymentMode}
                      onChange={(e) => setExpPaymentMode(e.target.value as PaymentMode)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-1.5 py-1 text-slate-800 text-xs focus:bg-white focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="Cash">Cash</option>
                      <option value="Bank Transfer">Bank</option>
                      <option value="UPI">UPI</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="col-span-2 sm:col-span-2 flex space-x-1.5">
                    <button
                      type="button"
                      onClick={handleAddExpense}
                      className="flex-1 bg-sky-700 hover:bg-sky-800 text-white font-semibold py-1 px-3 rounded shadow-xs text-xs transition-colors"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelExpense}
                      className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold py-1 px-2.5 rounded text-xs transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ---------------- SECTION 3: ITEM OUTWARD ---------------- */}
            <div className="bg-white rounded border border-emerald-300/80 shadow-2xs overflow-hidden">
              <div className="bg-emerald-100/70 border-b border-emerald-200 px-3 py-1.5 flex items-center justify-between">
                <span className="font-bold text-emerald-900 tracking-wide">Item Outward</span>
                <span className="text-[11px] text-emerald-700 font-medium">Finished Bricks Sales & Dispatch</span>
              </div>

              <div className="p-3 space-y-2.5">
                {/* Row 1: Customer, Date & Slip No */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-6">
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-slate-600 font-semibold">Customer Name :</label>
                      <button
                        type="button"
                        onClick={() => {
                          setPartyModalType('Customer');
                          setPartyModalOpen(true);
                        }}
                        className="text-[11px] text-emerald-700 hover:text-emerald-900 font-semibold hover:underline"
                      >
                        + Add Customer
                      </button>
                    </div>
                    <select
                      value={outPartyId}
                      onChange={(e) => setOutPartyId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 font-medium focus:bg-white focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="">-- Select Customer / Party --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.partyName} {c.city ? `(${c.city})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-slate-600 font-semibold mb-0.5">Date :</label>
                    <input
                      type="date"
                      value={outDate}
                      onChange={(e) => setOutDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-slate-600 font-semibold mb-0.5">Outward Slip No :</label>
                    <input
                      type="text"
                      value={outSlipNo}
                      onChange={(e) => setOutSlipNo(e.target.value)}
                      placeholder="Outward slip no."
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {/* Row 2: Outward Fields Grid (Matching Screenshot) */}
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                  <div className="col-span-2 sm:col-span-2">
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-slate-600 font-semibold">Item Name</label>
                      <button
                        type="button"
                        onClick={() => setQuickProdOpen(true)}
                        className="text-[11px] text-emerald-700 hover:text-emerald-900 font-semibold hover:underline"
                      >
                        + Add Product
                      </button>
                    </div>
                    <select
                      value={outProductId}
                      onChange={(e) => handleProductChange(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 font-medium focus:bg-white focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="">-- Select Product --</option>
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Quantity</label>
                    <input
                      type="number"
                      value={outQuantity}
                      onChange={(e) => setOutQuantity(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 font-mono focus:bg-white focus:ring-1 focus:ring-emerald-500 text-right"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Unit</label>
                    <select
                      value={outUnit}
                      onChange={(e) => setOutUnit(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="PCS">PCS</option>
                      <option value="Bricks">Bricks</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Rate</label>
                    <input
                      type="number"
                      value={outRate}
                      onChange={(e) => setOutRate(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 font-mono focus:bg-white focus:ring-1 focus:ring-emerald-500 text-right"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-0.5">Total Amt.</label>
                    <div className="w-full bg-slate-100 border border-slate-300 rounded px-2 py-1 text-slate-900 font-bold font-mono text-right truncate">
                      {formatINR(outTotalAmt)}
                    </div>
                  </div>

                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-slate-600 font-semibold mb-0.5">Remark</label>
                    <input
                      type="text"
                      value={outRemark}
                      onChange={(e) => setOutRemark(e.target.value)}
                      placeholder="Remarks"
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="w-full sm:w-1/3">
                  <PaymentModeSelector
                    value={outPaymentMode}
                    onChange={(m) => setOutPaymentMode(m as PaymentMode)}
                    label="Payment"
                  />
                </div>
              </div>
            </div>

            {/* ---------------- BOTTOM ACTIONS TOOLBAR ---------------- */}
            <div className="bg-slate-200/80 px-4 py-2.5 rounded border border-slate-300 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleSave}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-6 rounded shadow hover:shadow-md transition-all text-sm flex items-center space-x-1.5"
                >
                  <span>Save</span>
                </button>

                {(editTripNo || editInwardId || editOutwardId) && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-semibold py-1.5 px-4 rounded shadow-xs transition-colors text-sm"
                  >
                    Delete
                  </button>
                )}
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setInwQnty('');
                    setOutQuantity('');
                    setExpensesList([]);
                  }}
                  className="bg-slate-100 hover:bg-white text-slate-700 border border-slate-300 font-semibold py-1.5 px-4 rounded text-sm transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="bg-slate-700 hover:bg-slate-800 text-white font-semibold py-1.5 px-5 rounded text-sm transition-colors"
                >
                  Exit
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- HELPER MODALS ---------------- */}
      <PartyFormModal
        open={partyModalOpen}
        onClose={() => setPartyModalOpen(false)}
        defaultType={partyModalType}
      />

      {/* Quick Raw Material Modal */}
      <Modal open={quickRmOpen} onClose={() => setQuickRmOpen(false)} title="Quick Add Raw Material" maxWidth="sm">
        <div className="space-y-3 p-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Material Name *</label>
            <input
              type="text"
              value={quickRmName}
              onChange={(e) => setQuickRmName(e.target.value)}
              placeholder="e.g. Flyash Grade A"
              className="w-full border rounded px-3 py-1.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
              <select
                value={quickRmUnit}
                onChange={(e) => setQuickRmUnit(e.target.value as WeightUnit)}
                className="w-full border rounded px-2 py-1.5 text-sm"
              >
                <option value="TON">TON</option>
                <option value="KG">KG</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default Rate</label>
              <input
                type="number"
                value={quickRmRate}
                onChange={(e) => setQuickRmRate(Number(e.target.value))}
                className="w-full border rounded px-2 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end space-x-2 pt-2 border-t">
            <button type="button" onClick={() => setQuickRmOpen(false)} className="px-3 py-1.5 text-sm border rounded">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!quickRmName.trim()) return;
                const created = addRawMaterial({
                  code: `RM-${String(state.rawMaterials.length + 1).padStart(3, '0')}`,
                  name: quickRmName.trim(),
                  category: quickRmCat,
                  preferredUnit: quickRmUnit,
                  defaultRatePerTon: quickRmRate,
                  minStockKg: 10000,
                  openingStockKg: 0,
                  status: 'Active',
                });
                setInwRawMaterialId(created.id);
                setInwUnit(created.preferredUnit);
                setInwRate(String(created.defaultRatePerTon || quickRmRate));
                setQuickRmName('');
                setQuickRmOpen(false);
              }}
              className="px-4 py-1.5 text-sm bg-sky-700 text-white rounded font-medium"
            >
              Add Material
            </button>
          </div>
        </div>
      </Modal>

      {/* Quick Product Modal */}
      <Modal open={quickProdOpen} onClose={() => setQuickProdOpen(false)} title="Quick Add Finished Product" maxWidth="sm">
        <div className="space-y-3 p-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name *</label>
            <input
              type="text"
              value={quickProdName}
              onChange={(e) => setQuickProdName(e.target.value)}
              placeholder="e.g. Special Red Bricks"
              className="w-full border rounded px-3 py-1.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
              <select
                value={quickProdUnit}
                onChange={(e) => setQuickProdUnit(e.target.value)}
                className="w-full border rounded px-2 py-1.5 text-sm"
              >
                <option value="PCS">PCS</option>
                <option value="Bricks">Bricks</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Selling Rate (₹)</label>
              <input
                type="number"
                value={quickProdRate}
                onChange={(e) => setQuickProdRate(Number(e.target.value))}
                className="w-full border rounded px-2 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end space-x-2 pt-2 border-t">
            <button type="button" onClick={() => setQuickProdOpen(false)} className="px-3 py-1.5 text-sm border rounded">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!quickProdName.trim()) return;
                const created = addProduct({
                  code: `PRD-${String(state.products.length + 1).padStart(3, '0')}`,
                  name: quickProdName.trim(),
                  category: quickProdCat,
                  unit: quickProdUnit,
                  defaultSellingRate: quickProdRate,
                  defaultRateUnit: 'Per Brick',
                  minStock: 5000,
                  openingStock: 0,
                  status: 'Active',
                });
                setOutProductId(created.id);
                setOutUnit(created.unit || 'PCS');
                setOutRate(String(created.defaultSellingRate || quickProdRate));
                setQuickProdName('');
                setQuickProdOpen(false);
              }}
              className="px-4 py-1.5 text-sm bg-emerald-700 text-white rounded font-medium"
            >
              Add Product
            </button>
          </div>
        </div>
      </Modal>

      {/* Quick Vehicle Modal */}
      <Modal open={quickVehOpen} onClose={() => setQuickVehOpen(false)} title="Quick Add Vehicle" maxWidth="sm">
        <div className="space-y-3 p-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Number *</label>
            <input
              type="text"
              value={quickVehNum}
              onChange={(e) => setQuickVehNum(e.target.value.toUpperCase())}
              placeholder="e.g. GJ-16-AV-4821"
              className="w-full border rounded px-3 py-1.5 text-sm uppercase font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select
                value={quickVehType}
                onChange={(e) => setQuickVehType(e.target.value as VehicleType)}
                className="w-full border rounded px-2 py-1.5 text-sm"
              >
                <option value="Own">Own Vehicle</option>
                <option value="Hired">Hired / Market</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Owner / Transporter</label>
              <input
                type="text"
                value={quickVehOwner}
                onChange={(e) => setQuickVehOwner(e.target.value)}
                placeholder="Self / Transporter"
                className="w-full border rounded px-2 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end space-x-2 pt-2 border-t">
            <button type="button" onClick={() => setQuickVehOpen(false)} className="px-3 py-1.5 text-sm border rounded">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!quickVehNum.trim()) return;
                const created = addVehicle({
                  vehicleName: quickVehNum.trim(),
                  vehicleNumber: quickVehNum.trim(),
                  type: quickVehType,
                  owner: quickVehOwner.trim() || 'Self',
                  purchaseCost: 0,
                  additionalCost: 0,
                  status: 'Active',
                });
                setGadiNum(created.vehicleNumber);
                setVehicleId(created.id);
                setQuickVehNum('');
                setQuickVehOpen(false);
              }}
              className="px-4 py-1.5 text-sm bg-sky-700 text-white rounded font-medium"
            >
              Add Vehicle
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
