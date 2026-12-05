import {
  AdjustmentNote,
  CustomerPayment,
  ERPState,
  InwardTransaction,
  OutwardTransaction,
  Party,
  Product,
  PurchaseBill,
  RawMaterial,
  SalesInvoice,
  SupplierPayment,
  Vehicle,
  Machine,
  PaymentStatus,
} from '../types/erp';
import { getTodayISO } from './format';

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface RawMaterialStockSummary {
  material: RawMaterial;
  openingStockKg: number;
  totalInwardKg: number;
  totalConsumedKg: number;
  adjustmentsNetKg: number;
  availableStockKg: number;
  status: 'Out of Stock' | 'Low Stock' | 'Adequate';
}

export function getRawMaterialStock(state: ERPState, materialId: string): RawMaterialStockSummary | null {
  const material = state.rawMaterials.find((m) => m.id === materialId);
  if (!material) return null;

  const totalInwardKg = state.inwardTransactions
    .filter((t) => t.rawMaterialId === materialId)
    .reduce((sum, t) => sum + t.normalizedKg, 0);

  const totalConsumedKg = state.productionTransactions
    .filter((p) => p.rawMaterialId === materialId)
    .reduce((sum, p) => sum + p.normalizedConsumedKg, 0);

  const adjustmentsNetKg = state.stockAdjustments
    .filter((a) => a.itemType === 'RawMaterial' && a.itemId === materialId)
    .reduce((sum, a) => sum + (a.direction === 'Add' ? a.quantityNormalized : -a.quantityNormalized), 0);

  const availableStockKg = round2(material.openingStockKg + totalInwardKg + adjustmentsNetKg - totalConsumedKg);

  let status: 'Out of Stock' | 'Low Stock' | 'Adequate' = 'Adequate';
  if (availableStockKg <= 0) status = 'Out of Stock';
  else if (availableStockKg < material.minStockKg) status = 'Low Stock';

  return {
    material,
    openingStockKg: material.openingStockKg,
    totalInwardKg,
    totalConsumedKg,
    adjustmentsNetKg,
    availableStockKg,
    status,
  };
}

export interface ProductStockSummary {
  product: Product;
  openingStock: number;
  totalProducedGood: number;
  totalDamaged: number;
  totalInwardToSelf: number;
  totalDispatched: number;
  adjustmentsNet: number;
  availableStock: number;
  status: 'Out of Stock' | 'Low Stock' | 'Adequate';
}

export function getProductStock(state: ERPState, productId: string): ProductStockSummary | null {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return null;

  const partyMap = new Map(state.parties.map((p) => [p.id, p]));
  const trips = state.tripEntries || [];
  const tripOutIds = new Set(trips.map((t) => t.outwardTxId).filter(Boolean));

  const prodTxns = state.productionTransactions.filter((p) => p.productId === productId);
  const totalProducedGood = prodTxns.reduce((sum, p) => sum + p.netGoodBricks, 0);
  const totalDamaged = prodTxns.reduce((sum, p) => sum + p.damagedRejected, 0);

  const totalInwardToSelf = trips
    .filter((t) => t.itemId === productId && partyMap.get(t.customerPartyId)?.isSelf)
    .reduce((sum, t) => sum + (t.quantity || 0), 0);

  const tripDispatched = trips
    .filter((t) => t.itemId === productId && partyMap.get(t.supplierPartyId)?.isSelf)
    .reduce((sum, t) => sum + (t.quantity || 0), 0);

  const standaloneDispatched = state.outwardTransactions
    .filter((o) => o.productId === productId && !tripOutIds.has(o.id))
    .reduce((sum, o) => sum + o.quantity, 0);

  const totalDispatched = round2(tripDispatched + standaloneDispatched);

  const adjustmentsNet = state.stockAdjustments
    .filter((a) => a.itemType === 'Product' && a.itemId === productId)
    .reduce((sum, a) => sum + (a.direction === 'Add' ? a.quantityNormalized : -a.quantityNormalized), 0);

  const availableStock = round2(
    product.openingStock + totalProducedGood + totalInwardToSelf + adjustmentsNet - totalDispatched
  );

  let status: 'Out of Stock' | 'Low Stock' | 'Adequate' = 'Adequate';
  if (availableStock <= 0) status = 'Out of Stock';
  else if (availableStock < product.minStock) status = 'Low Stock';

  return {
    product,
    openingStock: product.openingStock,
    totalProducedGood,
    totalDamaged,
    totalInwardToSelf,
    totalDispatched,
    adjustmentsNet,
    availableStock,
    status,
  };
}

export interface InvoiceFinancials {
  invoice: SalesInvoice;
  allocatedReceived: number;
  creditNotesAmount: number;
  settledAmount: number;
  pendingAmount: number;
  status: PaymentStatus;
  isOverdue: boolean;
}

export function getSalesInvoiceFinancials(state: ERPState, invoice: SalesInvoice): InvoiceFinancials {
  const allocatedReceived = round2(
    state.customerPayments.reduce((sum, p) => {
      const alloc = p.allocations.find((a) => a.invoiceId === invoice.id);
      return sum + (alloc ? alloc.amount : 0);
    }, 0)
  );

  const creditNotesAmount = round2(
    state.adjustments
      .filter((a) => a.type === 'Credit Note' && a.referenceType === 'Sales Invoice' && a.referenceId === invoice.id)
      .reduce((sum, a) => sum + a.amount, 0)
  );

  const settledAmount = round2(allocatedReceived + creditNotesAmount);
  const pendingAmount = Math.max(0, round2(invoice.finalAmount - settledAmount));
  const today = getTodayISO();
  const isOverdue = pendingAmount > 0.01 && Boolean(invoice.dueDate) && invoice.dueDate < today;

  let status: PaymentStatus = 'Unpaid';
  if (pendingAmount <= 0.01) status = 'Paid';
  else if (isOverdue) status = 'Overdue';
  else if (settledAmount > 0.01) status = 'Partial';

  return {
    invoice,
    allocatedReceived,
    creditNotesAmount,
    settledAmount,
    pendingAmount,
    status,
    isOverdue,
  };
}

export interface PurchaseBillFinancials {
  bill: PurchaseBill;
  allocatedPaid: number;
  debitNotesAmount: number;
  settledAmount: number;
  pendingAmount: number;
  status: PaymentStatus;
  isOverdue: boolean;
}

export function getPurchaseBillFinancials(state: ERPState, bill: PurchaseBill): PurchaseBillFinancials {
  const allocatedPaid = round2(
    state.supplierPayments.reduce((sum, p) => {
      const alloc = p.allocations.find((a) => a.purchaseBillId === bill.id);
      return sum + (alloc ? alloc.amount : 0);
    }, 0)
  );

  const debitNotesAmount = round2(
    state.adjustments
      .filter((a) => a.type === 'Debit Note' && a.referenceType === 'Purchase Bill' && a.referenceId === bill.id)
      .reduce((sum, a) => sum + a.amount, 0)
  );

  const settledAmount = round2(allocatedPaid + debitNotesAmount);
  const pendingAmount = Math.max(0, round2(bill.finalAmount - settledAmount));
  const today = getTodayISO();
  const isOverdue = pendingAmount > 0.01 && Boolean(bill.dueDate) && bill.dueDate < today;

  let status: PaymentStatus = 'Unpaid';
  if (pendingAmount <= 0.01) status = 'Paid';
  else if (isOverdue) status = 'Overdue';
  else if (settledAmount > 0.01) status = 'Partial';

  return {
    bill,
    allocatedPaid,
    debitNotesAmount,
    settledAmount,
    pendingAmount,
    status,
    isOverdue,
  };
}

export interface PartyFinancialSummary {
  party: Party;
  // Receivable account (strictly separate)
  totalSales: number;
  totalPaymentsReceived: number;
  allocatedPaymentsReceived: number;
  unallocatedCustomerAdvance: number;
  totalCreditNotes: number;
  outstandingReceivable: number;
  customerAdvanceBalance: number;
  // Payable account (strictly separate)
  totalPurchases: number;
  totalPaymentsMade: number;
  allocatedPaymentsMade: number;
  unallocatedSupplierAdvance: number;
  totalDebitNotes: number;
  outstandingPayable: number;
  supplierAdvanceBalance: number;
  // Net position (informational only; never offsets accounts)
  netBalance: number;
  balanceDirection: 'Net Receivable' | 'Net Payable' | 'Settled';
  netLabel: string;
  lastTransactionDate: string | null;
}

export function getPartyFinancialSummary(state: ERPState, partyId: string): PartyFinancialSummary | null {
  const party = state.parties.find((p) => p.id === partyId);
  if (!party) return null;

  const partyInvoices = state.salesInvoices.filter((i) => i.partyId === partyId);
  const partyBills = state.purchaseBills.filter((b) => b.partyId === partyId);
  const custPayments = state.customerPayments.filter((p) => p.partyId === partyId);
  const suppPayments = state.supplierPayments.filter((p) => p.partyId === partyId);
  const partyAdjustments = state.adjustments.filter((a) => a.partyId === partyId);

  const totalSales = round2(partyInvoices.reduce((s, i) => s + i.finalAmount, 0));
  const totalPaymentsReceived = round2(custPayments.reduce((s, p) => s + p.amount, 0));
  const allocatedPaymentsReceived = round2(
    custPayments.reduce((s, p) => s + p.allocations.reduce((as, a) => as + a.amount, 0), 0)
  );
  const unallocatedCustomerAdvance = Math.max(0, round2(totalPaymentsReceived - allocatedPaymentsReceived));
  const totalCreditNotes = round2(
    partyAdjustments.filter((a) => a.type === 'Credit Note').reduce((s, a) => s + a.amount, 0)
  );
  const rawReceivable = round2(totalSales - totalPaymentsReceived - totalCreditNotes);
  const outstandingReceivable = Math.max(0, rawReceivable);
  const customerAdvanceBalance = rawReceivable < 0 ? Math.abs(rawReceivable) : 0;

  const totalPurchases = round2(partyBills.reduce((s, b) => s + b.finalAmount, 0));
  const totalPaymentsMade = round2(suppPayments.reduce((s, p) => s + p.amount, 0));
  const allocatedPaymentsMade = round2(
    suppPayments.reduce((s, p) => s + p.allocations.reduce((as, a) => as + a.amount, 0), 0)
  );
  const unallocatedSupplierAdvance = Math.max(0, round2(totalPaymentsMade - allocatedPaymentsMade));
  const totalDebitNotes = round2(
    partyAdjustments.filter((a) => a.type === 'Debit Note').reduce((s, a) => s + a.amount, 0)
  );
  const rawPayable = round2(totalPurchases - totalPaymentsMade - totalDebitNotes);
  const outstandingPayable = Math.max(0, rawPayable);
  const supplierAdvanceBalance = rawPayable < 0 ? Math.abs(rawPayable) : 0;

  const netBalance = round2(outstandingReceivable - outstandingPayable);
  let balanceDirection: 'Net Receivable' | 'Net Payable' | 'Settled' = 'Settled';
  let netLabel = 'Settled Net Position.';
  if (netBalance > 0.01) {
    balanceDirection = 'Net Receivable';
    netLabel = 'Net Receivable – Party owes us.';
  } else if (netBalance < -0.01) {
    balanceDirection = 'Net Payable';
    netLabel = 'Net Payable – We owe the party.';
  }

  const allDates = [
    ...partyInvoices.map((i) => i.date),
    ...partyBills.map((b) => b.date),
    ...custPayments.map((p) => p.date),
    ...suppPayments.map((p) => p.date),
    ...partyAdjustments.map((a) => a.date),
  ].sort();

  return {
    party,
    totalSales,
    totalPaymentsReceived,
    allocatedPaymentsReceived,
    unallocatedCustomerAdvance,
    totalCreditNotes,
    outstandingReceivable,
    customerAdvanceBalance,
    totalPurchases,
    totalPaymentsMade,
    allocatedPaymentsMade,
    unallocatedSupplierAdvance,
    totalDebitNotes,
    outstandingPayable,
    supplierAdvanceBalance,
    netBalance,
    balanceDirection,
    netLabel,
    lastTransactionDate: allDates.length ? allDates[allDates.length - 1] : null,
  };
}

export interface VehicleTripRecord {
  id: string;
  date: string;
  tripType: 'Inward' | 'Outward';
  sourceId: string;
  referenceNumber: string;
  challanNumber: string;
  vehicleType: 'Own' | 'Hired';
  vehicleId: string | null;
  vehicleNumber: string;
  driverName: string;
  partyId: string;
  itemName: string;
  quantityDisplay: string;
  rawKg: number;
  bricksCount: number;
}

export function getAllVehicleTrips(state: ERPState): VehicleTripRecord[] {
  const tripEntries = state.tripEntries || [];
  const linkedInIds = new Set(tripEntries.map((t) => t.inwardTxId).filter(Boolean));
  const linkedOutIds = new Set(tripEntries.map((t) => t.outwardTxId).filter(Boolean));
  const vehMap = new Map(state.vehicles.map((v) => [v.id, v]));
  const partyMap = new Map(state.parties.map((p) => [p.id, p]));

  const unifiedTrips: VehicleTripRecord[] = tripEntries
    .filter((t) => Boolean(t.vehicleNumber || t.vehicleId))
    .map((t) => {
      const veh = t.vehicleId ? vehMap.get(t.vehicleId) : undefined;
      const supplier = partyMap.get(t.supplierPartyId);
      const isFromSelf = Boolean(supplier?.isSelf);
      return {
        id: `trip_uni_${t.id}`,
        date: t.inwardDate,
        tripType: isFromSelf ? 'Outward' : 'Inward',
        sourceId: t.id,
        referenceNumber: `Trip ${t.bookNo}/${String(t.tripNo).padStart(3, '0')}`,
        challanNumber: t.outwardSlipNo || t.inwardSlipNo || '-',
        vehicleType: veh?.type || 'Own',
        vehicleId: t.vehicleId,
        vehicleNumber: t.vehicleNumber,
        driverName: t.driverName,
        partyId: isFromSelf ? t.customerPartyId : t.supplierPartyId,
        itemName: t.itemName || 'Item',
        quantityDisplay: `${t.quantity} ${t.unit}`,
        rawKg: t.unit === 'TON' ? t.quantity * 1000 : t.unit === 'KG' ? t.quantity : 0,
        bricksCount: t.unit === 'Bricks' || t.unit === 'PCS' || t.unit === 'NOS' ? t.quantity : 0,
      };
    });

  const inwardTrips: VehicleTripRecord[] = state.inwardTransactions
    .filter((t) => !linkedInIds.has(t.id) && Boolean(t.vehicleNumber || t.vehicleId))
    .map((t) => {
      const mat = state.products.find((p) => p.id === t.rawMaterialId) || state.rawMaterials.find((m) => m.id === t.rawMaterialId);
      return {
        id: `trip_in_${t.id}`,
        date: t.date,
        tripType: 'Inward',
        sourceId: t.id,
        referenceNumber: t.inwardNumber,
        challanNumber: t.challanNumber,
        vehicleType: t.vehicleType,
        vehicleId: t.vehicleId,
        vehicleNumber: t.vehicleNumber,
        driverName: t.driverName,
        partyId: t.partyId,
        itemName: mat?.name ?? 'Item',
        quantityDisplay: `${t.quantity} ${t.unit}`,
        rawKg: t.normalizedKg,
        bricksCount: 0,
      };
    });

  const outwardTrips: VehicleTripRecord[] = state.outwardTransactions
    .filter((o) => !linkedOutIds.has(o.id) && Boolean(o.vehicleNumber || o.vehicleId))
    .map((o) => {
      const prod = state.products.find((p) => p.id === o.productId);
      return {
        id: `trip_out_${o.id}`,
        date: o.date,
        tripType: 'Outward',
        sourceId: o.id,
        referenceNumber: o.outwardNumber,
        challanNumber: o.challanNumber,
        vehicleType: o.vehicleType,
        vehicleId: o.vehicleId,
        vehicleNumber: o.vehicleNumber,
        driverName: o.driverName,
        partyId: o.partyId,
        itemName: prod?.name ?? 'Item',
        quantityDisplay: `${o.quantity.toLocaleString('en-IN')} ${o.unit}`,
        rawKg: 0,
        bricksCount: o.quantity,
      };
    });

  return [...unifiedTrips, ...inwardTrips, ...outwardTrips].sort((a, b) => b.date.localeCompare(a.date));
}

export interface VehicleStats {
  vehicle: Vehicle;
  totalTrips: number;
  inwardTrips: number;
  outwardTrips: number;
  rawMaterialTransportedKg: number;
  bricksTransported: number;
  totalExpenses: number;
  totalVehicleCost: number;
}

export function getVehicleStats(state: ERPState, vehicleId: string): VehicleStats | null {
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return null;

  const trips = getAllVehicleTrips(state).filter(
    (tr) => tr.vehicleId === vehicleId || tr.vehicleNumber.toUpperCase() === vehicle.vehicleNumber.toUpperCase()
  );
  const inwardTrips = trips.filter((t) => t.tripType === 'Inward').length;
  const outwardTrips = trips.filter((t) => t.tripType === 'Outward').length;
  const rawMaterialTransportedKg = trips.reduce((s, t) => s + t.rawKg, 0);
  const bricksTransported = trips.reduce((s, t) => s + t.bricksCount, 0);

  const tripExpensesTotal = (state.tripEntries || [])
    .filter((t) => t.vehicleId === vehicleId || t.vehicleNumber.toUpperCase() === vehicle.vehicleNumber.toUpperCase())
    .reduce((s, t) => s + (t.totalExpense || 0), 0);

  const totalExpenses = round2(
    state.vehicleExpenses.filter((e) => e.vehicleId === vehicleId).reduce((s, e) => s + e.amount, 0) +
      tripExpensesTotal
  );
  const totalVehicleCost = round2(vehicle.purchaseCost + vehicle.additionalCost + totalExpenses);

  return {
    vehicle,
    totalTrips: trips.length,
    inwardTrips,
    outwardTrips,
    rawMaterialTransportedKg,
    bricksTransported,
    totalExpenses,
    totalVehicleCost,
  };
}

export interface MachineStats {
  machine: Machine;
  capitalCost: number;
  totalMaintenanceCost: number;
  maintenanceCount: number;
  totalMachineryCost: number;
  lastServiceDate: string | null;
}

export function getMachineStats(state: ERPState, machineId: string): MachineStats | null {
  const machine = (state.machines || []).find((m) => m.id === machineId);
  if (!machine) return null;

  const logs = (state.machineryCosts || []).filter((c) => c.machineId === machineId);
  const capitalCost = round2((machine.purchaseCost || 0) + (machine.installationCost || 0));
  const totalMaintenanceCost = round2(logs.reduce((s, c) => s + (c.amount || 0), 0));
  const lastServiceDate =
    logs.length > 0 ? [...logs].sort((a, b) => b.date.localeCompare(a.date))[0].date : null;

  return {
    machine,
    capitalCost,
    totalMaintenanceCost,
    maintenanceCount: logs.length,
    totalMachineryCost: round2(capitalCost + totalMaintenanceCost),
    lastServiceDate,
  };
}

export interface StockMovementRow {
  id: string;
  sourceId: string;
  date: string;
  referenceNumber: string;
  movementType:
    | 'Raw Material Inward'
    | 'Raw Material Consumption'
    | 'Brick Production'
    | 'Finished Product Outward'
    | 'Stock Adjustment';
  itemType: 'RawMaterial' | 'Product';
  itemId: string;
  itemName: string;
  quantity: number;
  unit: string;
  previousStock: number;
  added: number;
  deducted: number;
  currentStock: number;
  remarks: string;
  sourceRoute: string;
}

export function getStockMovementHistory(state: ERPState): StockMovementRow[] {
  type RawEvent = {
    id: string;
    sourceId: string;
    date: string;
    order: number;
    referenceNumber: string;
    movementType: StockMovementRow['movementType'];
    itemType: 'RawMaterial' | 'Product';
    itemId: string;
    itemName: string;
    displayQty: number;
    displayUnit: string;
    deltaNormalized: number;
    remarks: string;
    sourceRoute: string;
  };

  const events: RawEvent[] = [];
  const partyMap = new Map(state.parties.map((p) => [p.id, p]));
  const trips = state.tripEntries || [];
  const tripInIds = new Set(trips.map((t) => t.inwardTxId).filter(Boolean));
  const tripOutIds = new Set(trips.map((t) => t.outwardTxId).filter(Boolean));

  for (const tr of trips) {
    const sup = partyMap.get(tr.supplierPartyId);
    const cust = partyMap.get(tr.customerPartyId);
    const isToSelf = Boolean(cust?.isSelf);
    const isFromSelf = Boolean(sup?.isSelf);
    const delta = isToSelf ? tr.quantity : isFromSelf ? -tr.quantity : 0;
    events.push({
      id: `mv_trip_${tr.id}`,
      sourceId: tr.id,
      date: tr.inwardDate,
      order: 1,
      referenceNumber: `Trip ${tr.bookNo}/${String(tr.tripNo).padStart(3, '0')}`,
      movementType: isFromSelf && !isToSelf ? 'Finished Product Outward' : 'Raw Material Inward',
      itemType: 'Product',
      itemId: tr.itemId,
      itemName: tr.itemName || 'Item',
      displayQty: tr.quantity,
      displayUnit: tr.unit,
      deltaNormalized: delta,
      remarks: `${sup?.partyName || 'Supplier'} → ${cust?.partyName || 'Customer'} (${tr.vehicleNumber || 'No Vehicle'})`,
      sourceRoute: '/inventory/register',
    });
  }

  for (const t of state.inwardTransactions) {
    if (tripInIds.has(t.id)) continue;
    const mat = state.products.find((p) => p.id === t.rawMaterialId) || state.rawMaterials.find((m) => m.id === t.rawMaterialId);
    events.push({
      id: `mv_in_${t.id}`,
      sourceId: t.id,
      date: t.date,
      order: 1,
      referenceNumber: t.inwardNumber,
      movementType: 'Raw Material Inward',
      itemType: 'RawMaterial',
      itemId: t.rawMaterialId,
      itemName: mat?.name ?? 'Item',
      displayQty: t.quantity,
      displayUnit: t.unit,
      deltaNormalized: t.normalizedKg,
      remarks: t.remarks || `Challan: ${t.challanNumber || '-'}`,
      sourceRoute: '/inventory/register',
    });
  }

  for (const p of state.productionTransactions) {
    const mat = state.rawMaterials.find((m) => m.id === p.rawMaterialId);
    const prod = state.products.find((pr) => pr.id === p.productId);
    if (p.rawMaterialId && p.normalizedConsumedKg > 0) {
      events.push({
        id: `mv_cons_${p.id}`,
        sourceId: p.id,
        date: p.date,
        order: 2,
        referenceNumber: p.productionNumber,
        movementType: 'Raw Material Consumption',
        itemType: 'RawMaterial',
        itemId: p.rawMaterialId,
        itemName: mat?.name ?? 'Unknown Material',
        displayQty: p.rawMaterialConsumed,
        displayUnit: p.consumptionUnit,
        deltaNormalized: -p.normalizedConsumedKg,
        remarks: `Batch ${p.batchNumber} (${prod?.name ?? ''})`,
        sourceRoute: '/production/history',
      });
    }
    events.push({
      id: `mv_prod_${p.id}`,
      sourceId: p.id,
      date: p.date,
      order: 3,
      referenceNumber: p.productionNumber,
      movementType: 'Brick Production',
      itemType: 'Product',
      itemId: p.productId,
      itemName: prod?.name ?? 'Unknown Product',
      displayQty: p.netGoodBricks,
      displayUnit: prod?.unit ?? 'PCS',
      deltaNormalized: p.netGoodBricks,
      remarks: `Batch ${p.batchNumber} (Manufactured ${p.totalManufactured}, Rejected ${p.damagedRejected})`,
      sourceRoute: '/production/history',
    });
  }

  for (const o of state.outwardTransactions) {
    if (tripOutIds.has(o.id)) continue;
    const prod = state.products.find((pr) => pr.id === o.productId);
    events.push({
      id: `mv_out_${o.id}`,
      sourceId: o.id,
      date: o.date,
      order: 4,
      referenceNumber: o.outwardNumber,
      movementType: 'Finished Product Outward',
      itemType: 'Product',
      itemId: o.productId,
      itemName: prod?.name ?? 'Unknown Product',
      displayQty: o.quantity,
      displayUnit: o.unit,
      deltaNormalized: -o.quantity,
      remarks: o.remarks || `Challan: ${o.challanNumber || '-'}`,
      sourceRoute: '/inventory/outward',
    });
  }

  for (const adj of state.stockAdjustments) {
    const itemName =
      adj.itemType === 'RawMaterial'
        ? state.rawMaterials.find((m) => m.id === adj.itemId)?.name ?? 'Raw Material'
        : state.products.find((p) => p.id === adj.itemId)?.name ?? 'Product';
    events.push({
      id: `mv_adj_${adj.id}`,
      sourceId: adj.id,
      date: adj.date,
      order: 5,
      referenceNumber: adj.adjustmentNumber,
      movementType: 'Stock Adjustment',
      itemType: adj.itemType,
      itemId: adj.itemId,
      itemName,
      displayQty: adj.displayQty,
      displayUnit: adj.displayUnit,
      deltaNormalized: adj.direction === 'Add' ? adj.quantityNormalized : -adj.quantityNormalized,
      remarks: adj.remarks,
      sourceRoute: '/inventory/movements',
    });
  }

  // Sort chronologically to compute running balances accurately
  events.sort((a, b) => {
    const dCmp = a.date.localeCompare(b.date);
    return dCmp !== 0 ? dCmp : a.order - b.order;
  });

  const running = new Map<string, number>();
  for (const m of state.rawMaterials) running.set(`RawMaterial:${m.id}`, m.openingStockKg);
  for (const p of state.products) running.set(`Product:${p.id}`, p.openingStock);

  const rows: StockMovementRow[] = events.map((ev) => {
    const key = `${ev.itemType}:${ev.itemId}`;
    const prev = running.get(key) ?? 0;
    const added = ev.deltaNormalized > 0 ? ev.deltaNormalized : 0;
    const deducted = ev.deltaNormalized < 0 ? Math.abs(ev.deltaNormalized) : 0;
    const curr = round2(prev + ev.deltaNormalized);
    running.set(key, curr);

    return {
      id: ev.id,
      sourceId: ev.sourceId,
      date: ev.date,
      referenceNumber: ev.referenceNumber,
      movementType: ev.movementType,
      itemType: ev.itemType,
      itemId: ev.itemId,
      itemName: ev.itemName,
      quantity: ev.displayQty,
      unit: ev.displayUnit,
      previousStock: prev,
      added,
      deducted,
      currentStock: curr,
      remarks: ev.remarks,
      sourceRoute: ev.sourceRoute,
    };
  });

  return rows.reverse();
}

export interface DashboardMetrics {
  totalRawMaterialReceivedKg: number;
  totalRawMaterialConsumedKg: number;
  totalBricksManufactured: number;
  totalBricksDispatched: number;
  availableFinishedBricks: number;
  totalPurchaseAmount: number;
  totalSalesAmount: number;
  paymentsReceived: number;
  paymentsMade: number;
  outstandingReceivables: number;
  outstandingPayables: number;
  netOutstandingPosition: number;
  totalVehicleExpenses: number;
  totalMachinePurchaseCost: number;
  totalMachineryMaintenanceCost: number;
  totalMachineryCost: number;
}

export function getDashboardMetrics(state: ERPState): DashboardMetrics {
  const totalRawMaterialReceivedKg = state.inwardTransactions.reduce((s, t) => s + t.normalizedKg, 0);
  const totalRawMaterialConsumedKg = state.productionTransactions.reduce((s, p) => s + p.normalizedConsumedKg, 0);
  const totalBricksManufactured = state.productionTransactions.reduce((s, p) => s + p.netGoodBricks, 0);
  const totalBricksDispatched = state.outwardTransactions.reduce((s, o) => s + o.quantity, 0);
  const availableFinishedBricks = state.products.reduce((s, p) => {
    const stock = getProductStock(state, p.id);
    return s + (stock ? stock.availableStock : 0);
  }, 0);

  const totalPurchaseAmount = round2(state.purchaseBills.reduce((s, b) => s + b.finalAmount, 0));
  const totalSalesAmount = round2(state.salesInvoices.reduce((s, i) => s + i.finalAmount, 0));
  const paymentsReceived = round2(state.customerPayments.reduce((s, p) => s + p.amount, 0));
  const paymentsMade = round2(state.supplierPayments.reduce((s, p) => s + p.amount, 0));

  let outstandingReceivables = 0;
  let outstandingPayables = 0;
  for (const party of state.parties) {
    const summary = getPartyFinancialSummary(state, party.id);
    if (summary) {
      outstandingReceivables += summary.outstandingReceivable;
      outstandingPayables += summary.outstandingPayable;
    }
  }
  outstandingReceivables = round2(outstandingReceivables);
  outstandingPayables = round2(outstandingPayables);
  const netOutstandingPosition = round2(outstandingReceivables - outstandingPayables);
  const totalVehicleExpenses = round2(state.vehicleExpenses.reduce((s, e) => s + e.amount, 0));
  const totalMachinePurchaseCost = round2(
    (state.machines || []).reduce((s, m) => s + (m.purchaseCost || 0) + (m.installationCost || 0), 0)
  );
  const totalMachineryMaintenanceCost = round2(
    (state.machineryCosts || []).reduce((s, c) => s + (c.amount || 0), 0)
  );
  const totalMachineryCost = round2(totalMachinePurchaseCost + totalMachineryMaintenanceCost);

  return {
    totalRawMaterialReceivedKg,
    totalRawMaterialConsumedKg,
    totalBricksManufactured,
    totalBricksDispatched,
    availableFinishedBricks,
    totalPurchaseAmount,
    totalSalesAmount,
    paymentsReceived,
    paymentsMade,
    outstandingReceivables,
    outstandingPayables,
    netOutstandingPosition,
    totalVehicleExpenses,
    totalMachinePurchaseCost,
    totalMachineryMaintenanceCost,
    totalMachineryCost,
  };
}
