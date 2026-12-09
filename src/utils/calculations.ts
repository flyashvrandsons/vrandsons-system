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
  totalDispatched: number;
  adjustmentsNet: number;
  availableStock: number;
  status: 'Out of Stock' | 'Low Stock' | 'Adequate';
}

export function getProductStock(state: ERPState, productId: string): ProductStockSummary | null {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return null;

  const prodTxns = state.productionTransactions.filter((p) => p.productId === productId);
  const totalProducedGood = prodTxns.reduce((sum, p) => sum + p.netGoodBricks, 0);
  const totalDamaged = prodTxns.reduce((sum, p) => sum + p.damagedRejected, 0);

  const totalDispatched = state.outwardTransactions
    .filter((o) => o.productId === productId)
    .reduce((sum, o) => sum + o.quantity, 0);

  const adjustmentsNet = state.stockAdjustments
    .filter((a) => a.itemType === 'Product' && a.itemId === productId)
    .reduce((sum, a) => sum + (a.direction === 'Add' ? a.quantityNormalized : -a.quantityNormalized), 0);

  const availableStock = Math.round(product.openingStock + totalProducedGood + adjustmentsNet - totalDispatched);

  let status: 'Out of Stock' | 'Low Stock' | 'Adequate' = 'Adequate';
  if (availableStock <= 0) status = 'Out of Stock';
  else if (availableStock < product.minStock) status = 'Low Stock';

  return {
    product,
    openingStock: product.openingStock,
    totalProducedGood,
    totalDamaged,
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
  explicitSettledAmount: number;
  settledAmount: number;
  pendingAmount: number;
  status: PaymentStatus;
  isOverdue: boolean;
}

export function getSalesInvoiceFinancials(state: ERPState, invoice: SalesInvoice): InvoiceFinancials {
  const partyInvoices = state.salesInvoices
    .filter((i) => i.partyId === invoice.partyId)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.invoiceNumber.localeCompare(b.invoiceNumber) ||
        a.id.localeCompare(b.id)
    );
  const validInvIds = new Set(partyInvoices.map((i) => i.id));

  const partyPayments = state.customerPayments.filter((p) => p.partyId === invoice.partyId);
  const totalPaymentsReceived = round2(partyPayments.reduce((s, p) => s + (p.amount || 0), 0));

  const explicitByInv = new Map<string, number>();
  for (const p of partyPayments) {
    for (const a of p.allocations || []) {
      if (validInvIds.has(a.invoiceId)) {
        explicitByInv.set(a.invoiceId, round2((explicitByInv.get(a.invoiceId) || 0) + (a.amount || 0)));
      }
    }
  }

  const explicitCrByInv = new Map<string, number>();
  let totalCreditNotes = 0;
  for (const adj of state.adjustments) {
    if (adj.partyId !== invoice.partyId || adj.type !== 'Credit Note') continue;
    totalCreditNotes = round2(totalCreditNotes + (adj.amount || 0));
    if (adj.referenceType === 'Sales Invoice' && adj.referenceId && validInvIds.has(adj.referenceId)) {
      explicitCrByInv.set(
        adj.referenceId,
        round2((explicitCrByInv.get(adj.referenceId) || 0) + (adj.amount || 0))
      );
    }
  }

  // Direct total settlement pool for this party (never trapped on individual entries)
  let remainingPool = Math.max(0, round2(totalPaymentsReceived + totalCreditNotes));
  const today = getTodayISO();

  for (const inv of partyInvoices) {
    const invTotal = Math.max(0, round2(inv.finalAmount));
    const settledAmount = round2(Math.min(invTotal, remainingPool));
    remainingPool = round2(Math.max(0, remainingPool - settledAmount));

    if (inv.id === invoice.id) {
      const explicitPaid = round2(explicitByInv.get(inv.id) || 0);
      const creditNotesAmount = round2(explicitCrByInv.get(inv.id) || 0);
      const explicitSettledAmount = round2(explicitPaid + creditNotesAmount);
      const pendingAmount = Math.max(0, round2(invTotal - settledAmount));
      const isOverdue = pendingAmount > 0.01 && Boolean(inv.dueDate) && inv.dueDate < today;

      let status: PaymentStatus = 'Unpaid';
      if (pendingAmount <= 0.01) status = 'Paid';
      else if (isOverdue) status = 'Overdue';
      else if (settledAmount > 0.01) status = 'Partial';

      return {
        invoice,
        allocatedReceived: settledAmount,
        creditNotesAmount,
        explicitSettledAmount,
        settledAmount,
        pendingAmount,
        status,
        isOverdue,
      };
    }
  }

  // Fallback if invoice wasn't in state.salesInvoices
  const isOverdue = invoice.finalAmount > 0.01 && Boolean(invoice.dueDate) && invoice.dueDate < today;
  return {
    invoice,
    allocatedReceived: 0,
    creditNotesAmount: 0,
    explicitSettledAmount: 0,
    settledAmount: 0,
    pendingAmount: Math.max(0, round2(invoice.finalAmount)),
    status: invoice.finalAmount <= 0.01 ? 'Paid' : isOverdue ? 'Overdue' : 'Unpaid',
    isOverdue,
  };
}

export interface PurchaseBillFinancials {
  bill: PurchaseBill;
  allocatedPaid: number;
  debitNotesAmount: number;
  explicitSettledAmount: number;
  settledAmount: number;
  pendingAmount: number;
  status: PaymentStatus;
  isOverdue: boolean;
}

export function getPurchaseBillFinancials(state: ERPState, bill: PurchaseBill): PurchaseBillFinancials {
  const partyBills = state.purchaseBills
    .filter((b) => b.partyId === bill.partyId)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.purchaseNumber.localeCompare(b.purchaseNumber) ||
        a.id.localeCompare(b.id)
    );
  const validBillIds = new Set(partyBills.map((b) => b.id));

  const partyPayments = state.supplierPayments.filter((p) => p.partyId === bill.partyId);
  const totalPaymentsMade = round2(partyPayments.reduce((s, p) => s + (p.amount || 0), 0));

  const explicitByBill = new Map<string, number>();
  for (const p of partyPayments) {
    for (const a of p.allocations || []) {
      if (validBillIds.has(a.purchaseBillId)) {
        explicitByBill.set(
          a.purchaseBillId,
          round2((explicitByBill.get(a.purchaseBillId) || 0) + (a.amount || 0))
        );
      }
    }
  }

  const explicitDrByBill = new Map<string, number>();
  let totalDebitNotes = 0;
  for (const adj of state.adjustments) {
    if (adj.partyId !== bill.partyId || adj.type !== 'Debit Note') continue;
    totalDebitNotes = round2(totalDebitNotes + (adj.amount || 0));
    if (adj.referenceType === 'Purchase Bill' && adj.referenceId && validBillIds.has(adj.referenceId)) {
      explicitDrByBill.set(
        adj.referenceId,
        round2((explicitDrByBill.get(adj.referenceId) || 0) + (adj.amount || 0))
      );
    }
  }

  // Direct total settlement pool for this supplier (never trapped on individual entries)
  let remainingPool = Math.max(0, round2(totalPaymentsMade + totalDebitNotes));
  const today = getTodayISO();

  for (const b of partyBills) {
    const billTotal = Math.max(0, round2(b.finalAmount));
    const settledAmount = round2(Math.min(billTotal, remainingPool));
    remainingPool = round2(Math.max(0, remainingPool - settledAmount));

    if (b.id === bill.id) {
      const explicitPaid = round2(explicitByBill.get(b.id) || 0);
      const debitNotesAmount = round2(explicitDrByBill.get(b.id) || 0);
      const explicitSettledAmount = round2(explicitPaid + debitNotesAmount);
      const pendingAmount = Math.max(0, round2(billTotal - settledAmount));
      const isOverdue = pendingAmount > 0.01 && Boolean(b.dueDate) && b.dueDate < today;

      let status: PaymentStatus = 'Unpaid';
      if (pendingAmount <= 0.01) status = 'Paid';
      else if (isOverdue) status = 'Overdue';
      else if (settledAmount > 0.01) status = 'Partial';

      return {
        bill,
        allocatedPaid: settledAmount,
        debitNotesAmount,
        explicitSettledAmount,
        settledAmount,
        pendingAmount,
        status,
        isOverdue,
      };
    }
  }

  const isOverdue = bill.finalAmount > 0.01 && Boolean(bill.dueDate) && bill.dueDate < today;
  return {
    bill,
    allocatedPaid: 0,
    debitNotesAmount: 0,
    explicitSettledAmount: 0,
    settledAmount: 0,
    pendingAmount: Math.max(0, round2(bill.finalAmount)),
    status: bill.finalAmount <= 0.01 ? 'Paid' : isOverdue ? 'Overdue' : 'Unpaid',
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
  const inwardTrips: VehicleTripRecord[] = state.inwardTransactions
    .filter((t) => Boolean(t.vehicleNumber || t.vehicleId))
    .map((t) => {
      const mat = state.rawMaterials.find((m) => m.id === t.rawMaterialId);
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
        itemName: mat?.name ?? 'Raw Material',
        quantityDisplay: `${t.quantity} ${t.unit}`,
        rawKg: t.normalizedKg,
        bricksCount: 0,
      };
    });

  const outwardTrips: VehicleTripRecord[] = state.outwardTransactions
    .filter((o) => Boolean(o.vehicleNumber || o.vehicleId))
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
        itemName: prod?.name ?? 'Finished Bricks',
        quantityDisplay: `${o.quantity.toLocaleString('en-IN')} ${o.unit}`,
        rawKg: 0,
        bricksCount: o.quantity,
      };
    });

  return [...inwardTrips, ...outwardTrips].sort((a, b) => b.date.localeCompare(a.date));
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

  const totalExpenses = round2(
    state.vehicleExpenses.filter((e) => e.vehicleId === vehicleId).reduce((s, e) => s + e.amount, 0)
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

  for (const t of state.inwardTransactions) {
    const mat = state.rawMaterials.find((m) => m.id === t.rawMaterialId);
    events.push({
      id: `mv_in_${t.id}`,
      sourceId: t.id,
      date: t.date,
      order: 1,
      referenceNumber: t.inwardNumber,
      movementType: 'Raw Material Inward',
      itemType: 'RawMaterial',
      itemId: t.rawMaterialId,
      itemName: mat?.name ?? 'Unknown Material',
      displayQty: t.quantity,
      displayUnit: t.unit,
      deltaNormalized: t.normalizedKg,
      remarks: t.remarks || `Challan: ${t.challanNumber || '-'}`,
      sourceRoute: '/inventory/inward',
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

  const outstandingReceivables = round2(
    state.salesInvoices.reduce((s, inv) => s + getSalesInvoiceFinancials(state, inv).pendingAmount, 0)
  );
  const outstandingPayables = round2(
    state.purchaseBills.reduce((s, bill) => s + getPurchaseBillFinancials(state, bill).pendingAmount, 0)
  );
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

export const TEAM_LABOUR_ID = 'lbr_monthly_team';

export interface MonthlyLabourCostRow {
  monthKey: string; // 'YYYY-MM'
  label: string; // 'Nov 26'
  fullLabel: string; // 'November 2026'
  labourPaid: number;
  bricksProduced: number;
  productionBatches: number;
  costPerBrick: number;
  paymentCount: number;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatMonthKeyLabel(monthKey: string, full = false): string {
  const [y, m] = monthKey.split('-');
  const idx = Math.max(0, Math.min(11, Number(m) - 1));
  if (!y || Number.isNaN(idx)) return monthKey;
  return full ? `${FULL_MONTHS[idx]} ${y}` : `${SHORT_MONTHS[idx]} ${y.slice(2)}`;
}

/** Aggregate monthly labour payouts (`DAILY_PAY`) alongside bricks manufactured & cost per brick. */
export function getMonthlyLabourCostSeries(state: ERPState): MonthlyLabourCostRow[] {
  const map = new Map<
    string,
    {
      monthKey: string;
      labourPaid: number;
      bricksProduced: number;
      productionBatches: number;
      paymentCount: number;
    }
  >();

  const ensure = (isoDate: string) => {
    const k = (isoDate || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(k)) return null;
    if (!map.has(k)) {
      map.set(k, {
        monthKey: k,
        labourPaid: 0,
        bricksProduced: 0,
        productionBatches: 0,
        paymentCount: 0,
      });
    }
    return map.get(k)!;
  };

  for (const p of state.productionTransactions || []) {
    const row = ensure(p.date);
    if (!row) continue;
    row.bricksProduced += Number(p.netGoodBricks) || 0;
    row.productionBatches += 1;
  }

  for (const t of state.labourTransactions || []) {
    if (t.entryType !== 'DAILY_PAY') continue;
    const row = ensure(t.date);
    if (!row) continue;
    row.labourPaid += Number(t.amount) || 0;
    row.paymentCount += 1;
  }

  return Array.from(map.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((r) => {
      const labourPaid = round2(r.labourPaid);
      const costPerBrick = r.bricksProduced > 0 ? round2(labourPaid / r.bricksProduced) : 0;
      return {
        monthKey: r.monthKey,
        label: formatMonthKeyLabel(r.monthKey, false),
        fullLabel: formatMonthKeyLabel(r.monthKey, true),
        labourPaid,
        bricksProduced: r.bricksProduced,
        productionBatches: r.productionBatches,
        costPerBrick,
        paymentCount: r.paymentCount,
      };
    });
}

export interface LabourStats {
  totalDailyPaid: number;
  totalUdharTaken: number;
  totalUdharRepaid: number;
  udharBalance: number;
  todayDailyPaid: number;
  txCount: number;
  monthlyTxCount: number;
}

export function getLabourStats(state: ERPState, labourId: string, todayISO?: string): LabourStats {
  const today = todayISO || new Date().toISOString().slice(0, 10);
  const txs = (state.labourTransactions || []).filter((t) => t.labourId === labourId);

  const monthlyTxs = txs.filter((t) => t.entryType === 'DAILY_PAY');
  const totalDailyPaid = round2(monthlyTxs.reduce((s, t) => s + (t.amount || 0), 0));
  const totalUdharTaken = round2(
    txs.filter((t) => t.entryType === 'UDHAR_GIVEN').reduce((s, t) => s + (t.amount || 0), 0)
  );
  const totalUdharRepaid = round2(
    txs.filter((t) => t.entryType === 'UDHAR_REPAID').reduce((s, t) => s + (t.amount || 0), 0)
  );
  const udharBalance = round2(totalUdharTaken - totalUdharRepaid);
  const todayDailyPaid = round2(
    monthlyTxs
      .filter((t) => t.date === today)
      .reduce((s, t) => s + (t.amount || 0), 0)
  );

  return {
    totalDailyPaid,
    totalUdharTaken,
    totalUdharRepaid,
    udharBalance,
    todayDailyPaid,
    txCount: txs.length,
    monthlyTxCount: monthlyTxs.length,
  };
}
