import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  ERPState,
  Party,
  PartyAddress,
  Company,
  RawMaterial,
  Product,
  Vehicle,
  InwardTransaction,
  PurchaseBill,
  ProductionTransaction,
  OutwardTransaction,
  SalesInvoice,
  CustomerPayment,
  SupplierPayment,
  AdjustmentNote,
  VehicleExpense,
  VehicleExpenseCategory,
  Machine,
  MachineryCost,
  MachineryCostCategory,
  Labour,
  LabourEntryType,
  LabourTransaction,
  GeneratedBill,
  GeneratedBillType,
  GeneratedBillGstType,
  GeneratedBillItem,
  LoginLog,
  PaymentMode,
  StockAdjustment,
  BusinessSettings,
} from '../types/erp';
import { readLocalLoginLogs } from '../utils/loginTracker';

const GENERATED_BILLS_FALLBACK_KEY = 'vr_erp_generated_bills_v1';

function readLocalGeneratedBills(): GeneratedBill[] {
  try {
    const raw = localStorage.getItem(GENERATED_BILLS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GeneratedBill[]) : [];
  } catch {
    return [];
  }
}

function writeLocalGeneratedBills(bills: GeneratedBill[]) {
  try {
    localStorage.setItem(GENERATED_BILLS_FALLBACK_KEY, JSON.stringify(bills));
  } catch {
    // ignore storage errors
  }
}

type ErrorReporter = (operation: string, message: string) => void;
let errorReporter: ErrorReporter | null = null;

export function setSupabaseErrorHandler(handler: ErrorReporter | null) {
  errorReporter = handler;
}

function reportError(operation: string, error: unknown) {
  const msg =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: string }).message)
      : String(error || 'Unknown database error');
  console.error(`[Supabase] ${operation}:`, error);
  if (errorReporter) {
    errorReporter(operation, msg);
  }
}

export interface RemoteLoadResult {
  partial: Partial<ERPState>;
  hasRemoteBusinessData: boolean;
  machineryTablesMissing?: boolean;
  labourTablesMissing?: boolean;
  generatedBillsTableMissing?: boolean;
  loginLogsTableMissing?: boolean;
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: string }).code || '') : '';
  const msg = 'message' in error ? String((error as { message?: string }).message || '').toLowerCase() : '';
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

// Map DB vehicle expense category + vendor tag back to app category
function mapExpenseCategoryFromDb(dbCat: string, vendorTag?: string): VehicleExpenseCategory {
  if (vendorTag === 'CAT:Repair') return 'Repair';
  if (vendorTag === 'CAT:Permit') return 'Permit';
  if (
    dbCat === 'Fuel' ||
    dbCat === 'Maintenance' ||
    dbCat === 'Repair' ||
    dbCat === 'Insurance' ||
    dbCat === 'Permit' ||
    dbCat === 'Manage' ||
    dbCat === 'Other'
  ) {
    return dbCat;
  }
  return 'Other';
}

function mapExpenseCategoryToDb(cat: VehicleExpenseCategory): { dbCategory: string; vendorTag: string } {
  if (cat === 'Repair') return { dbCategory: 'Maintenance', vendorTag: 'CAT:Repair' };
  if (cat === 'Permit') return { dbCategory: 'RTO', vendorTag: 'CAT:Permit' };
  return { dbCategory: cat, vendorTag: '' };
}

// Load full state from Supabase
export async function loadERPStateFromSupabase(): Promise<RemoteLoadResult | null> {
  if (!isSupabaseConfigured) return null;

  try {
    const [
      companiesRes,
      partiesRes,
      addressesRes,
      rawMaterialsRes,
      productsRes,
      vehiclesRes,
      inwardRes,
      billsRes,
      productionRes,
      outwardRes,
      invoicesRes,
      customerPaymentsRes,
      supplierPaymentsRes,
      adjustmentsRes,
      vehicleExpensesRes,
      stockAdjustmentsRes,
      settingsRes,
      machinesRes,
      machineryCostsRes,
      laboursRes,
      labourTxRes,
      generatedBillsRes,
      loginLogsRes,
    ] = await Promise.all([
      supabase.from('companies').select('*'),
      supabase.from('parties').select('*'),
      supabase.from('party_addresses').select('*'),
      supabase.from('raw_materials').select('*'),
      supabase.from('products').select('*'),
      supabase.from('vehicles').select('*'),
      supabase.from('inward_transactions').select('*'),
      supabase.from('purchase_bills').select('*'),
      supabase.from('production_transactions').select('*'),
      supabase.from('outward_transactions').select('*'),
      supabase.from('sales_invoices').select('*'),
      supabase.from('customer_payments').select('*'),
      supabase.from('supplier_payments').select('*'),
      supabase.from('adjustment_notes').select('*'),
      supabase.from('vehicle_expenses').select('*'),
      supabase.from('stock_adjustments').select('*'),
      supabase.from('business_settings').select('*').limit(1),
      supabase.from('machines').select('*'),
      supabase.from('machinery_costs').select('*'),
      supabase.from('labours').select('*'),
      supabase.from('labour_transactions').select('*'),
      supabase.from('generated_bills').select('*'),
      supabase.from('login_logs').select('*').order('logged_in_at', { ascending: false }).limit(500),
    ]);

    const machineryTablesMissing = Boolean(
      (machinesRes.error && isMissingTableError(machinesRes.error)) ||
        (machineryCostsRes.error && isMissingTableError(machineryCostsRes.error))
    );

    const machineryHardErr =
      (!isMissingTableError(machinesRes.error) ? machinesRes.error : null) ||
      (!isMissingTableError(machineryCostsRes.error) ? machineryCostsRes.error : null);

    const labourTablesMissing = Boolean(
      (laboursRes.error && isMissingTableError(laboursRes.error)) ||
        (labourTxRes.error && isMissingTableError(labourTxRes.error))
    );

    const labourHardErr =
      (!isMissingTableError(laboursRes.error) ? laboursRes.error : null) ||
      (!isMissingTableError(labourTxRes.error) ? labourTxRes.error : null);

    const generatedBillsTableMissing = Boolean(
      generatedBillsRes.error && isMissingTableError(generatedBillsRes.error)
    );
    const generatedBillsHardErr =
      !isMissingTableError(generatedBillsRes.error) ? generatedBillsRes.error : null;

    const loginLogsTableMissing = Boolean(
      loginLogsRes.error && isMissingTableError(loginLogsRes.error)
    );
    const loginLogsHardErr =
      !isMissingTableError(loginLogsRes.error) ? loginLogsRes.error : null;

    const firstErr =
      companiesRes.error ||
      partiesRes.error ||
      addressesRes.error ||
      rawMaterialsRes.error ||
      productsRes.error ||
      vehiclesRes.error ||
      inwardRes.error ||
      billsRes.error ||
      productionRes.error ||
      outwardRes.error ||
      invoicesRes.error ||
      customerPaymentsRes.error ||
      supplierPaymentsRes.error ||
      adjustmentsRes.error ||
      vehicleExpensesRes.error ||
      stockAdjustmentsRes.error ||
      settingsRes.error ||
      machineryHardErr ||
      labourHardErr ||
      generatedBillsHardErr ||
      loginLogsHardErr;

    if (firstErr) {
      reportError('Load database state', firstErr);
      return null;
    }

    const companies: Company[] = (companiesRes.data || []).map((c: any) => ({
      id: c.id,
      companyCode: c.company_code,
      name: c.name,
      gstin: c.gstin || '',
      pan: c.pan || '',
      address: c.address || '',
      city: c.city || '',
      state: c.state || 'Gujarat',
      pinCode: c.pin_code || '',
      phone: c.phone || '',
      email: c.email || '',
      status: 'Active',
      createdAt: c.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    }));

    const parties: Party[] = (partiesRes.data || []).map((p: any) => ({
      id: p.id,
      partyCode: p.party_code,
      partyName: p.name,
      contactPerson: p.contact_person || '',
      mobile: p.mobile || '',
      alternateMobile: p.alternate_mobile || '',
      email: p.email || '',
      gstNumber: p.gstin || '',
      type: p.party_type === 'CUSTOMER' ? 'Customer' : p.party_type === 'SUPPLIER' ? 'Supplier' : 'Both',
      companyId: p.company_id || null,
      city: p.city || '',
      state: p.state || 'Gujarat',
      pinCode: p.pin_code || '',
      remarks: p.remarks || '',
      status: 'Active',
      createdAt: p.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    }));

    const partyById = new Map(parties.map((p) => [p.id, p]));

    const partyAddresses: PartyAddress[] = (addressesRes.data || []).map((a: any) => {
      const linkedParty = partyById.get(a.party_id);
      return {
        id: a.id,
        partyId: a.party_id,
        addressName: a.label || 'Main Office / Site',
        fullAddress: a.address_line,
        city: a.city || '',
        state: a.state || 'Gujarat',
        pinCode: a.pin_code || '',
        contactPerson: linkedParty?.contactPerson || '',
        contactNumber: linkedParty?.mobile || '',
        isDefault: Boolean(a.is_default),
      };
    });

    const rawMaterials: RawMaterial[] = (rawMaterialsRes.data || []).map((r: any) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category || 'Flyash',
      preferredUnit: r.default_unit || 'TON',
      openingStockKg: Number(r.opening_stock_kg) || 0,
      minStockKg: Number(r.min_stock_kg) || 0,
      defaultRatePerTon: Math.round((Number(r.standard_rate_per_kg) || 0) * 1000 * 100) / 100,
      status: r.is_active ? 'Active' : 'Inactive',
      description: r.remarks || '',
    }));

    const products: Product[] = (productsRes.data || []).map((pr: any) => ({
      id: pr.id,
      code: pr.code,
      name: pr.name,
      category: 'Flyash Bricks',
      unit: pr.default_unit || 'PCS',
      openingStock: Number(pr.opening_stock) || 0,
      minStock: Number(pr.min_stock) || 0,
      defaultSellingRate: Number(pr.standard_sales_rate) || 0,
      defaultRateUnit: 'Per Brick',
      status: pr.is_active ? 'Active' : 'Inactive',
      description: pr.remarks || '',
    }));

    const vehicles: Vehicle[] = (vehiclesRes.data || []).map((v: any) => {
      const rawNum = String(v.vehicle_number || '');
      const vehicleNumber = rawNum.startsWith('UNREG-') ? '' : rawNum;
      const vehicleName = String(v.driver_name || '').trim() || vehicleNumber || v.vehicle_code;
      return {
        id: v.id,
        vehicleCode: v.vehicle_code,
        vehicleName,
        vehicleNumber,
        owner: v.owner_name || 'Self',
        type: v.vehicle_type === 'OWN' ? 'Own' : 'Hired',
        purchaseCost: 0,
        additionalCost: 0,
        remarks: v.remarks || '',
        status: v.is_active ? 'Active' : 'Inactive',
      };
    });

    // Build maps to cross-link inwardTransactions <-> purchaseBills cleanly
    const billsRaw = billsRes.data || [];
    const billByInwardId = new Map<string, any>(billsRaw.map((b: any) => [b.inward_id, b]));
    const inwardRaw = inwardRes.data || [];
    const inwardById = new Map<string, any>(inwardRaw.map((i: any) => [i.id, i]));

    const inwardTransactions: InwardTransaction[] = inwardRaw
      .map((i: any) => {
        const linkedBill = billByInwardId.get(i.id);
        const linkedParty = partyById.get(i.party_id);
        return {
          id: i.id,
          inwardNumber: i.inward_number,
          purchaseBillId: linkedBill?.id || '',
          date: i.date,
          financialYear: i.financial_year,
          partyId: i.party_id,
          companyId: linkedParty?.companyId || null,
          rawMaterialId: i.raw_material_id,
          quantity: Number(i.quantity),
          unit: i.unit,
          normalizedKg: Number(i.normalized_kg),
          purchaseRate: Number(i.purchase_rate),
          rateUnit: i.rate_unit,
          subtotal: Number(i.gross_amount),
          discount: Number(i.discount),
          freightCharges: Number(i.freight_charges),
          taxPercent: Number(i.tax_percent),
          taxAmount: Number(i.cgst) + Number(i.sgst) + Number(i.igst),
          finalAmount: Number(i.total_amount),
          paymentDueDate: linkedBill?.due_date || i.date,
          vehicleType: i.vehicle_type,
          vehicleId: i.vehicle_id || null,
          vehicleNumber: i.vehicle_number || '',
          driverName: i.driver_name || '',
          challanNumber: i.challan_number || '',
          factoryDeliveryAddress: i.factory_delivery_address || '',
          deliveryPerson: i.delivery_person || '',
          remarks: i.remarks || '',
          createdAt: i.created_at?.slice(0, 10) || i.date,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const purchaseBills: PurchaseBill[] = billsRaw
      .map((b: any) => {
        const linkedInward = inwardById.get(b.inward_id);
        const linkedParty = partyById.get(b.party_id);
        return {
          id: b.id,
          purchaseNumber: b.bill_number,
          inwardTransactionId: b.inward_id,
          date: b.date,
          dueDate: b.due_date,
          financialYear: b.financial_year,
          partyId: b.party_id,
          companyId: linkedParty?.companyId || null,
          rawMaterialId: linkedInward?.raw_material_id || '',
          quantity: Number(linkedInward?.quantity) || 0,
          unit: linkedInward?.unit || 'TON',
          normalizedKg: Number(linkedInward?.normalized_kg) || 0,
          rate: Number(linkedInward?.purchase_rate) || 0,
          rateUnit: linkedInward?.rate_unit || 'Per TON',
          subtotal: Number(b.gross_amount),
          discount: Number(b.discount),
          freightCharges: Number(b.freight_charges),
          taxableAmount: Number(b.taxable_amount),
          taxPercent: Number(b.tax_percent),
          gstMode: (b.gst_mode === 'IGST' ? 'IGST' : b.gst_mode === 'NONE' ? 'NONE' : 'CGST_SGST') as
            | 'CGST_SGST'
            | 'IGST'
            | 'NONE',
          cgst: Number(b.cgst),
          sgst: Number(b.sgst),
          igst: Number(b.igst),
          taxAmount: Number(b.cgst) + Number(b.sgst) + Number(b.igst),
          roundOff: 0,
          finalAmount: Number(b.total_amount),
          challanNumber: linkedInward?.challan_number || '',
          vehicleNumber: linkedInward?.vehicle_number || '',
          remarks: linkedInward?.remarks || '',
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const productionTransactions: ProductionTransaction[] = (productionRes.data || [])
      .map((p: any) => ({
        id: p.id,
        productionNumber: p.batch_number,
        batchNumber: p.batch_number,
        date: p.date,
        financialYear: p.financial_year,
        rawMaterialId: p.raw_material_id || '',
        rawMaterialConsumed: Number(p.raw_material_consumed) || 0,
        consumptionUnit: p.consumption_unit || 'TON',
        normalizedConsumedKg: Number(p.normalized_consumed_kg) || 0,
        productId: p.product_id,
        totalManufactured: Number(p.total_manufactured),
        netGoodBricks: Number(p.net_good_bricks),
        damagedRejected: Number(p.damaged_rejected),
        remarks: p.remarks || '',
        createdAt: p.created_at?.slice(0, 10) || p.date,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    // Build maps to cross-link outwardTransactions <-> salesInvoices cleanly
    const invoicesRaw = invoicesRes.data || [];
    const invoiceByOutwardId = new Map<string, any>(invoicesRaw.map((inv: any) => [inv.outward_id, inv]));
    const outwardRaw = outwardRes.data || [];
    const outwardById = new Map<string, any>(outwardRaw.map((o: any) => [o.id, o]));

    const outwardTransactions: OutwardTransaction[] = outwardRaw
      .map((o: any) => {
        const linkedInv = invoiceByOutwardId.get(o.id);
        const linkedParty = partyById.get(o.party_id);
        return {
          id: o.id,
          outwardNumber: o.dispatch_number,
          salesInvoiceId: linkedInv?.id || '',
          date: o.date,
          financialYear: o.financial_year,
          partyId: o.party_id,
          deliveryAddressId: o.delivery_address_id || null,
          companyId: linkedParty?.companyId || null,
          productId: o.product_id,
          quantity: Number(o.quantity),
          unit: o.unit || 'PCS',
          sellingRate: Number(o.selling_rate),
          rateUnit: o.rate_unit || 'Per Brick',
          subtotal: Number(o.gross_amount),
          discount: Number(o.discount),
          additionalCharges: Number(o.additional_charges),
          taxPercent: Number(o.tax_percent),
          taxAmount: Number(o.cgst) + Number(o.sgst) + Number(o.igst),
          finalAmount: Number(o.total_amount),
          paymentDueDate: linkedInv?.due_date || o.date,
          vehicleType: o.vehicle_type,
          vehicleId: o.vehicle_id || null,
          vehicleNumber: o.vehicle_number || '',
          driverName: o.driver_name || '',
          challanNumber: o.challan_number || '',
          deliveryPerson: o.delivery_person || '',
          remarks: o.remarks || '',
          createdAt: o.created_at?.slice(0, 10) || o.date,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const salesInvoices: SalesInvoice[] = invoicesRaw
      .map((inv: any) => {
        const linkedOut = outwardById.get(inv.outward_id);
        const linkedParty = partyById.get(inv.party_id);
        return {
          id: inv.id,
          invoiceNumber: inv.invoice_number,
          outwardTransactionId: inv.outward_id,
          date: inv.date,
          dueDate: inv.due_date,
          financialYear: inv.financial_year,
          partyId: inv.party_id,
          deliveryAddressId: inv.delivery_address_id || null,
          companyId: linkedParty?.companyId || null,
          productId: linkedOut?.product_id || '',
          quantity: Number(linkedOut?.quantity) || 0,
          unit: linkedOut?.unit || 'PCS',
          rate: Number(linkedOut?.selling_rate) || 0,
          rateUnit: linkedOut?.rate_unit || 'Per Brick',
          subtotal: Number(inv.gross_amount),
          discount: Number(inv.discount),
          additionalCharges: Number(inv.additional_charges),
          taxableAmount: Number(inv.taxable_amount),
          taxPercent: Number(inv.tax_percent),
          gstMode: (inv.gst_mode === 'IGST' ? 'IGST' : inv.gst_mode === 'NONE' ? 'NONE' : 'CGST_SGST') as
            | 'CGST_SGST'
            | 'IGST'
            | 'NONE',
          cgst: Number(inv.cgst),
          sgst: Number(inv.sgst),
          igst: Number(inv.igst),
          taxAmount: Number(inv.cgst) + Number(inv.sgst) + Number(inv.igst),
          roundOff: 0,
          finalAmount: Number(inv.total_amount),
          challanNumber: linkedOut?.challan_number || '',
          vehicleNumber: linkedOut?.vehicle_number || '',
          remarks: linkedOut?.remarks || '',
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const customerPayments: CustomerPayment[] = (customerPaymentsRes.data || [])
      .map((cp: any) => {
        const allocs = Array.isArray(cp.allocations) ? cp.allocations : [];
        return {
          id: cp.id,
          receiptNumber: cp.receipt_number,
          date: cp.date,
          financialYear: cp.financial_year,
          partyId: cp.party_id,
          amount: Number(cp.amount),
          paymentMode: cp.payment_mode,
          referenceNumber: cp.reference_number || '',
          isAdvance: allocs.length === 0,
          allocations: allocs,
          remarks: cp.notes || '',
          createdAt: cp.created_at?.slice(0, 10) || cp.date,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const supplierPayments: SupplierPayment[] = (supplierPaymentsRes.data || [])
      .map((sp: any) => {
        const allocs = Array.isArray(sp.allocations) ? sp.allocations : [];
        return {
          id: sp.id,
          paymentNumber: sp.payment_number,
          date: sp.date,
          financialYear: sp.financial_year,
          partyId: sp.party_id,
          amount: Number(sp.amount),
          paymentMode: sp.payment_mode,
          referenceNumber: sp.reference_number || '',
          isAdvance: allocs.length === 0,
          allocations: allocs,
          remarks: sp.notes || '',
          createdAt: sp.created_at?.slice(0, 10) || sp.date,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const adjustments: AdjustmentNote[] = (adjustmentsRes.data || [])
      .map((adj: any) => ({
        id: adj.id,
        adjustmentNumber: adj.adjustment_number,
        date: adj.date,
        financialYear: adj.financial_year,
        partyId: adj.party_id,
        type: (adj.adjustment_type === 'Debit Note' ? 'Debit Note' : 'Credit Note') as
          | 'Credit Note'
          | 'Debit Note',
        referenceType: 'General' as const,
        referenceId: null,
        amount: Number(adj.amount),
        reason: adj.reason,
        createdAt: adj.created_at?.slice(0, 10) || adj.date,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    const vehicleExpenses: VehicleExpense[] = (vehicleExpensesRes.data || [])
      .map((ve: any) => ({
        id: ve.id,
        vehicleId: ve.vehicle_id,
        date: ve.date,
        financialYear: ve.financial_year,
        category: mapExpenseCategoryFromDb(ve.expense_category, ve.vendor_name),
        description: ve.remarks || ve.expense_category,
        amount: Number(ve.amount),
        remarks: ve.remarks || '',
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    const stockAdjustments: StockAdjustment[] = (stockAdjustmentsRes.data || [])
      .map((sa: any) => ({
        id: sa.id,
        adjustmentNumber: sa.adjustment_number,
        date: sa.date,
        itemType: sa.item_type,
        itemId: sa.item_id,
        direction: (sa.direction === 'Add' ? 'Add' : 'Deduct') as 'Add' | 'Deduct',
        quantityNormalized: Number(sa.quantity_normalized),
        displayQty: Number(sa.quantity),
        displayUnit: sa.unit,
        remarks: sa.reason || '',
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    const machines: Machine[] = machineryTablesMissing
      ? []
      : (machinesRes.data || [])
          .map((m: any) => ({
            id: m.id,
            machineCode: m.machine_code,
            machineName: m.machine_name,
            category: m.category || 'Production Machine',
            serialNumber: m.serial_number || '',
            manufacturer: m.manufacturer || '',
            purchaseDate: m.purchase_date || '',
            purchaseCost: Number(m.purchase_cost || 0),
            installationCost: Number(m.installation_cost || 0),
            status: (m.status || 'Active') as Machine['status'],
            remarks: m.remarks || '',
            createdAt: m.created_at?.slice(0, 10) || m.purchase_date || '',
          }))
          .sort((a, b) => (b.purchaseDate || '').localeCompare(a.purchaseDate || ''));

    const machineryCosts: MachineryCost[] = machineryTablesMissing
      ? []
      : (machineryCostsRes.data || [])
          .map((mc: any) => ({
            id: mc.id,
            machineId: mc.machine_id,
            date: mc.date,
            financialYear: mc.financial_year,
            category: (mc.cost_category || 'Maintenance') as MachineryCostCategory,
            description: mc.description || mc.cost_category,
            vendorName: mc.vendor_name || '',
            amount: Number(mc.amount || 0),
            paymentMode: (mc.payment_mode || 'Cash') as PaymentMode,
            billNumber: mc.bill_number || '',
            remarks: mc.remarks || '',
            createdAt: mc.created_at?.slice(0, 10) || mc.date,
          }))
          .sort((a, b) => b.date.localeCompare(a.date));

    const labours: Labour[] = labourTablesMissing
      ? []
      : (laboursRes.data || []).map((lb: any) => ({
          id: lb.id,
          labourCode: lb.labour_code || '',
          name: lb.name,
          mobile: lb.mobile || '',
          role: lb.role || 'Worker',
          dailyWage: Number(lb.daily_wage || 0),
          joiningDate: lb.joining_date || '',
          status: (lb.status === 'Inactive' ? 'Inactive' : 'Active') as 'Active' | 'Inactive',
          remarks: lb.remarks || '',
          createdAt: lb.created_at?.slice(0, 10) || '',
        }));

    const labourTransactions: LabourTransaction[] = labourTablesMissing
      ? []
      : (labourTxRes.data || [])
          .map((lt: any) => ({
            id: lt.id,
            labourId: lt.labour_id,
            date: lt.date,
            financialYear: lt.financial_year,
            entryType: (lt.entry_type === 'UDHAR_GIVEN' || lt.entry_type === 'UDHAR_REPAID'
              ? lt.entry_type
              : 'DAILY_PAY') as LabourEntryType,
            amount: Number(lt.amount || 0),
            paymentMode: (lt.payment_mode || 'Cash') as PaymentMode,
            remarks: lt.remarks || '',
            createdAt: lt.created_at?.slice(0, 10) || lt.date,
          }))
          .sort((a, b) => b.date.localeCompare(a.date));

    const generatedBills: GeneratedBill[] = generatedBillsTableMissing
      ? readLocalGeneratedBills()
      : (generatedBillsRes.data || [])
          .map((gb: any) => ({
            id: gb.id,
            billNumber: String(gb.bill_number || ''),
            billType: (gb.bill_type === 'RETAIL INVOICE' || gb.bill_type === 'OTHER INVOICE'
              ? gb.bill_type
              : 'TAX INVOICE') as GeneratedBillType,
            date: gb.date,
            buyerName: gb.buyer_name || '',
            billName: gb.bill_name || '',
            address: gb.address || '',
            gstNumber: gb.gst_number || '',
            contactNo: gb.contact_no || '',
            deliveryAddress: gb.delivery_address || '',
            gstType: (gb.gst_type === 'OUT-STATE' || gb.gst_type === 'NONE'
              ? gb.gst_type
              : 'IN-STATE') as GeneratedBillGstType,
            items: Array.isArray(gb.items) ? (gb.items as GeneratedBillItem[]) : [],
            totalQuantity: Number(gb.total_quantity || 0),
            subtotal: Number(gb.subtotal || 0),
            cgstPercent: Number(gb.cgst_percent || 0),
            cgstAmount: Number(gb.cgst_amount || 0),
            sgstPercent: Number(gb.sgst_percent || 0),
            sgstAmount: Number(gb.sgst_amount || 0),
            igstPercent: Number(gb.igst_percent || 0),
            igstAmount: Number(gb.igst_amount || 0),
            roundOff: Number(gb.round_off || 0),
            grandTotal: Number(gb.grand_total || 0),
            bankBranch: gb.bank_branch || '',
            chequeNo: gb.cheque_no || '',
            chequeDate: gb.cheque_date || '',
            createdAt: gb.created_at?.slice(0, 10) || gb.date,
          }))
          .sort((a, b) => b.date.localeCompare(a.date));

    const loginLogs: LoginLog[] = loginLogsTableMissing
      ? readLocalLoginLogs()
      : (loginLogsRes.data || [])
          .map((ll: any) => {
            let lat: number | null =
              ll.latitude !== undefined && ll.latitude !== null ? Number(ll.latitude) : null;
            let lng: number | null =
              ll.longitude !== undefined && ll.longitude !== null ? Number(ll.longitude) : null;
            if ((lat === null || lng === null) && typeof ll.location === 'string') {
              const coordMatch = ll.location.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
              if (coordMatch) {
                lat = Number(coordMatch[1]);
                lng = Number(coordMatch[2]);
              }
            }
            return {
              id: ll.id,
              userId: ll.user_id || '',
              userName: ll.user_name || '',
              userEmail: ll.user_email || '',
              ipAddress: ll.ip_address || '',
              location: ll.location || '',
              latitude: lat,
              longitude: lng,
              city: ll.city || '',
              region: ll.region || '',
              country: ll.country || '',
              browser: ll.browser || '',
              os: ll.os || '',
              deviceType: ll.device_type || 'Desktop',
              userAgent: ll.user_agent || '',
              loginMethod: ll.login_method || 'Password + OTP',
              loggedInAt: ll.logged_in_at || ll.created_at || '',
            };
          })
          .sort((a, b) => b.loggedInAt.localeCompare(a.loggedInAt));

    let settingsPatch: Partial<BusinessSettings> | undefined;
    if (settingsRes.data && settingsRes.data[0]) {
      const s = settingsRes.data[0];
      let extSettings: Partial<BusinessSettings> = {};
      if (s.extra_settings && typeof s.extra_settings === 'object') {
        extSettings = s.extra_settings as Partial<BusinessSettings>;
      } else {
        try {
          const cachedExt = localStorage.getItem('vr_erp_settings_ext_v1');
          if (cachedExt) extSettings = JSON.parse(cachedExt) as Partial<BusinessSettings>;
        } catch {
          // ignore
        }
      }
      settingsPatch = {
        ...extSettings,
        businessName:
          s.company_name === undefined || s.company_name === null || s.company_name === 'Ankur Brick Works'
            ? 'Flyash Bricks'
            : s.company_name,
        financialYear: s.financial_year ?? extSettings.financialYear ?? 'FY 2026-27',
        invoicePrefix: s.invoice_prefix ?? extSettings.invoicePrefix ?? 'INV',
        purchasePrefix: s.purchase_prefix ?? extSettings.purchasePrefix ?? 'BILL',
        partyPrefix: s.party_prefix ?? extSettings.partyPrefix ?? 'PRT',
        gstin: s.gstin ?? '',
        factoryAddress:
          s.address !== undefined && s.address !== null
            ? s.address
            : extSettings.factoryAddress ?? 'Plot 42, GIDC Dahej, Bharuch, Gujarat - 392130',
        phone: s.phone ?? '',
        email: s.email ?? '',
        bankName: s.bank_name ?? '',
        accountNumber: s.bank_account_no ?? '',
        ifscCode: s.bank_ifsc ?? '',
        ...(Array.isArray(s.product_units) ? { productUnits: s.product_units } : {}),
        ...(Array.isArray(s.payment_modes) ? { paymentModes: s.payment_modes } : {}),
        ...(Array.isArray(s.machine_categories)
          ? { machineCategories: s.machine_categories }
          : (() => {
              try {
                const cached = localStorage.getItem('vr_erp_machine_categories_v1');
                if (cached) {
                  const parsed = JSON.parse(cached);
                  if (Array.isArray(parsed) && parsed.length > 0) return { machineCategories: parsed };
                }
              } catch {
                // ignore
              }
              return {};
            })()),
        ...(Array.isArray(s.machinery_cost_categories)
          ? { machineryCostCategories: s.machinery_cost_categories }
          : (() => {
              try {
                const cached = localStorage.getItem('vr_erp_machinery_cost_categories_v1');
                if (cached) {
                  const parsed = JSON.parse(cached);
                  if (Array.isArray(parsed) && parsed.length > 0) return { machineryCostCategories: parsed };
                }
              } catch {
                // ignore
              }
              return {};
            })()),
      };
    }

    const hasRemoteBusinessData =
      companies.length +
        parties.length +
        partyAddresses.length +
        rawMaterials.length +
        products.length +
        vehicles.length +
        inwardTransactions.length +
        purchaseBills.length +
        productionTransactions.length +
        outwardTransactions.length +
        salesInvoices.length +
        customerPayments.length +
        supplierPayments.length +
        adjustments.length +
        vehicleExpenses.length +
        machines.length +
        machineryCosts.length +
        labours.length +
        labourTransactions.length +
        generatedBills.length +
        stockAdjustments.length >
      0;

    return {
      hasRemoteBusinessData,
      machineryTablesMissing,
      labourTablesMissing,
      generatedBillsTableMissing,
      loginLogsTableMissing,
      partial: {
        companies,
        parties,
        partyAddresses,
        rawMaterials,
        products,
        vehicles,
        inwardTransactions,
        purchaseBills,
        productionTransactions,
        outwardTransactions,
        salesInvoices,
        customerPayments,
        supplierPayments,
        adjustments,
        vehicleExpenses,
        machines,
        machineryCosts,
        labours,
        labourTransactions,
        generatedBills,
        loginLogs,
        stockAdjustments,
        ...(settingsPatch ? { settings: settingsPatch as BusinessSettings } : {}),
      },
    };
  } catch (error) {
    reportError('Load database state', error);
    return null;
  }
}

// --------------------------------------------------------------------------
// UPSERT / SAVE HELPERS WITH EXPLICIT ERROR CHECKING & FIFO WRITE SERIALIZATION
// --------------------------------------------------------------------------

let dbWriteChain: Promise<unknown> = Promise.resolve();

function queueDbWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = dbWriteChain.then(task, task);
  dbWriteChain = run.catch(() => {});
  return run;
}

export function upsertCompanyInSupabase(company: Company): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('companies').upsert({
        id: company.id,
        company_code: company.companyCode,
        name: company.name,
        gstin: company.gstin || '',
        pan: (company as any).pan || '',
        address: company.address || '',
        city: company.city || '',
        state: company.state || 'Gujarat',
        pin_code: company.pinCode || '',
        phone: company.phone || '',
        email: company.email || '',
      });
      if (error) {
        reportError('Save company', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save company', e);
      return false;
    }
  });
}

export function upsertPartyInSupabase(party: Party): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('parties').upsert({
        id: party.id,
        party_code: party.partyCode,
        name: party.partyName,
        contact_person: party.contactPerson || '',
        mobile: party.mobile || '',
        alternate_mobile: party.alternateMobile || '',
        email: party.email || '',
        gstin: party.gstNumber || '',
        party_type: party.type === 'Customer' ? 'CUSTOMER' : party.type === 'Supplier' ? 'SUPPLIER' : 'BOTH',
        company_id: party.companyId || null,
        city: party.city || '',
        state: party.state || 'Gujarat',
        pin_code: party.pinCode || '',
        remarks: party.remarks || '',
      });
      if (error) {
        reportError('Save party', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save party', e);
      return false;
    }
  });
}

export function upsertPartyAddressInSupabase(addr: PartyAddress): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('party_addresses').upsert({
        id: addr.id,
        party_id: addr.partyId,
        label: addr.addressName || 'Site / Office',
        address_line: addr.fullAddress,
        city: addr.city || '',
        state: addr.state || 'Gujarat',
        pin_code: addr.pinCode || '',
        is_default: Boolean(addr.isDefault),
      });
      if (error) {
        reportError('Save address', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save address', e);
      return false;
    }
  });
}

export function upsertRawMaterialInSupabase(rm: RawMaterial): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('raw_materials').upsert({
        id: rm.id,
        code: rm.code,
        name: rm.name,
        category: rm.category || 'Flyash',
        default_unit: rm.preferredUnit || 'TON',
        opening_stock_kg: rm.openingStockKg || 0,
        min_stock_kg: rm.minStockKg || 0,
        standard_rate_per_kg: (rm.defaultRatePerTon || 0) / 1000,
        is_active: rm.status === 'Active',
        remarks: rm.description || '',
      });
      if (error) {
        reportError('Save raw material', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save raw material', e);
      return false;
    }
  });
}

export function upsertProductInSupabase(product: Product): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('products').upsert({
        id: product.id,
        code: product.code,
        name: product.name,
        default_unit: product.unit || 'PCS',
        opening_stock: product.openingStock || 0,
        min_stock: product.minStock || 0,
        standard_sales_rate: product.defaultSellingRate || 0,
        is_active: product.status === 'Active',
        remarks: product.description || '',
      });
      if (error) {
        reportError('Save product', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save product', e);
      return false;
    }
  });
}

export function upsertVehicleInSupabase(v: Vehicle): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const cleanNumber = (v.vehicleNumber || '').trim().toUpperCase();
      const { error } = await supabase.from('vehicles').upsert({
        id: v.id,
        vehicle_code: v.vehicleCode,
        vehicle_number: cleanNumber || `UNREG-${v.vehicleCode}`,
        vehicle_type: v.type === 'Own' ? 'OWN' : 'MARKET',
        capacity_tons: 0,
        owner_name: v.owner || '',
        driver_name: (v.vehicleName || '').trim(),
        is_active: v.status === 'Active',
        remarks: v.remarks || '',
      });
      if (error) {
        reportError('Save vehicle', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save vehicle', e);
      return false;
    }
  });
}

export function upsertInwardAndBillInSupabase(
  inward: InwardTransaction,
  bill: PurchaseBill
): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error: inwErr } = await supabase.from('inward_transactions').upsert({
        id: inward.id,
        inward_number: inward.inwardNumber,
        date: inward.date,
        financial_year: inward.financialYear,
        party_id: inward.partyId,
        raw_material_id: inward.rawMaterialId,
        quantity: inward.quantity,
        unit: inward.unit,
        normalized_kg: inward.normalizedKg,
        purchase_rate: inward.purchaseRate,
        rate_unit: inward.rateUnit,
        gross_amount: inward.subtotal,
        discount: inward.discount,
        freight_charges: inward.freightCharges,
        taxable_amount: bill.taxableAmount,
        gst_mode: bill.gstMode,
        tax_percent: inward.taxPercent,
        cgst: bill.cgst,
        sgst: bill.sgst,
        igst: bill.igst,
        total_amount: inward.finalAmount,
        challan_number: inward.challanNumber || '',
        vehicle_type: inward.vehicleType,
        vehicle_id: inward.vehicleId || null,
        vehicle_number: inward.vehicleNumber || '',
        driver_name: inward.driverName || '',
        factory_delivery_address: inward.factoryDeliveryAddress || '',
        delivery_person: inward.deliveryPerson || '',
        remarks: inward.remarks || '',
      });

      if (inwErr) {
        reportError('Save inward transaction', inwErr);
        return false;
      }

      const { error: billErr } = await supabase.from('purchase_bills').upsert({
        id: bill.id,
        bill_number: bill.purchaseNumber,
        inward_id: inward.id,
        date: bill.date,
        due_date: bill.dueDate,
        financial_year: bill.financialYear,
        party_id: bill.partyId,
        gross_amount: bill.subtotal,
        discount: bill.discount,
        freight_charges: bill.freightCharges,
        taxable_amount: bill.taxableAmount,
        gst_mode: bill.gstMode,
        tax_percent: bill.taxPercent,
        cgst: bill.cgst,
        sgst: bill.sgst,
        igst: bill.igst,
        total_amount: bill.finalAmount,
        status: 'Unpaid',
      });

      if (billErr) {
        reportError('Save purchase bill', billErr);
        return false;
      }

      return true;
    } catch (e) {
      reportError('Save inward & bill', e);
      return false;
    }
  });
}

export function upsertProductionInSupabase(p: ProductionTransaction): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('production_transactions').upsert({
        id: p.id,
        batch_number: p.batchNumber,
        date: p.date,
        financial_year: p.financialYear,
        raw_material_id: p.rawMaterialId || null,
        raw_material_consumed: p.rawMaterialConsumed || 0,
        consumption_unit: p.consumptionUnit || 'TON',
        normalized_consumed_kg: p.normalizedConsumedKg || 0,
        product_id: p.productId,
        total_manufactured: p.totalManufactured,
        net_good_bricks: p.netGoodBricks,
        damaged_rejected: p.damagedRejected,
        remarks: p.remarks || '',
      });
      if (error) {
        reportError('Save production batch', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save production batch', e);
      return false;
    }
  });
}

export function upsertOutwardAndInvoiceInSupabase(
  outward: OutwardTransaction,
  invoice: SalesInvoice
): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error: outErr } = await supabase.from('outward_transactions').upsert({
        id: outward.id,
        dispatch_number: outward.outwardNumber,
        date: outward.date,
        financial_year: outward.financialYear,
        party_id: outward.partyId,
        delivery_address_id: outward.deliveryAddressId || null,
        product_id: outward.productId,
        quantity: outward.quantity,
        unit: outward.unit,
        selling_rate: outward.sellingRate,
        rate_unit: outward.rateUnit,
        gross_amount: outward.subtotal,
        discount: outward.discount,
        additional_charges: outward.additionalCharges,
        taxable_amount: invoice.taxableAmount,
        gst_mode: invoice.gstMode,
        tax_percent: outward.taxPercent,
        cgst: invoice.cgst,
        sgst: invoice.sgst,
        igst: invoice.igst,
        total_amount: outward.finalAmount,
        challan_number: outward.challanNumber || '',
        vehicle_type: outward.vehicleType,
        vehicle_id: outward.vehicleId || null,
        vehicle_number: outward.vehicleNumber || '',
        driver_name: outward.driverName || '',
        delivery_person: outward.deliveryPerson || '',
        remarks: outward.remarks || '',
      });

      if (outErr) {
        reportError('Save outward dispatch', outErr);
        return false;
      }

      const { error: invErr } = await supabase.from('sales_invoices').upsert({
        id: invoice.id,
        invoice_number: invoice.invoiceNumber,
        outward_id: outward.id,
        date: invoice.date,
        due_date: invoice.dueDate,
        financial_year: invoice.financialYear,
        party_id: invoice.partyId,
        delivery_address_id: invoice.deliveryAddressId || null,
        gross_amount: invoice.subtotal,
        discount: invoice.discount,
        additional_charges: invoice.additionalCharges,
        taxable_amount: invoice.taxableAmount,
        gst_mode: invoice.gstMode,
        tax_percent: invoice.taxPercent,
        cgst: invoice.cgst,
        sgst: invoice.sgst,
        igst: invoice.igst,
        total_amount: invoice.finalAmount,
        status: 'Unpaid',
      });

      if (invErr) {
        reportError('Save sales invoice', invErr);
        return false;
      }

      return true;
    } catch (e) {
      reportError('Save outward & invoice', e);
      return false;
    }
  });
}

export function upsertCustomerPaymentInSupabase(cp: CustomerPayment): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('customer_payments').upsert({
        id: cp.id,
        receipt_number: cp.receiptNumber,
        date: cp.date,
        financial_year: cp.financialYear,
        party_id: cp.partyId,
        amount: cp.amount,
        payment_mode: cp.paymentMode,
        reference_number: cp.referenceNumber || '',
        notes: cp.remarks || '',
        allocations: cp.allocations || [],
      });
      if (error) {
        reportError('Save customer receipt', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save customer receipt', e);
      return false;
    }
  });
}

export function upsertSupplierPaymentInSupabase(sp: SupplierPayment): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('supplier_payments').upsert({
        id: sp.id,
        payment_number: sp.paymentNumber,
        date: sp.date,
        financial_year: sp.financialYear,
        party_id: sp.partyId,
        amount: sp.amount,
        payment_mode: sp.paymentMode,
        reference_number: sp.referenceNumber || '',
        notes: sp.remarks || '',
        allocations: sp.allocations || [],
      });
      if (error) {
        reportError('Save supplier payment', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save supplier payment', e);
      return false;
    }
  });
}

export function upsertVehicleExpenseInSupabase(ve: VehicleExpense): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { dbCategory, vendorTag } = mapExpenseCategoryToDb(ve.category);
      const { error } = await supabase.from('vehicle_expenses').upsert({
        id: ve.id,
        vehicle_id: ve.vehicleId,
        date: ve.date,
        financial_year: ve.financialYear,
        expense_category: dbCategory,
        amount: ve.amount,
        vendor_name: vendorTag,
        remarks: ve.remarks || ve.description || '',
      });
      if (error) {
        reportError('Save vehicle expense', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save vehicle expense', e);
      return false;
    }
  });
}

export function upsertMachineInSupabase(machine: Machine): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const payload = {
        id: machine.id,
        machine_code: machine.machineCode,
        machine_name: machine.machineName,
        category: machine.category || 'Production Machine',
        serial_number: machine.serialNumber || '',
        manufacturer: machine.manufacturer || '',
        purchase_date: machine.purchaseDate || null,
        purchase_cost: Number(machine.purchaseCost || 0),
        installation_cost: Number(machine.installationCost || 0),
        status: machine.status || 'Active',
        remarks: machine.remarks || '',
      };
      let { error } = await supabase.from('machines').upsert(payload);
      // Graceful fallback if live DB still has NOT NULL constraint on purchase_date
      if (error && !machine.purchaseDate && (error.code === '23502' || String(error.message || '').toLowerCase().includes('purchase_date'))) {
        const retry = await supabase.from('machines').upsert({
          ...payload,
          purchase_date: new Date().toISOString().slice(0, 10),
        });
        error = retry.error;
      }
      if (error) {
        reportError('Save machine', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save machine', e);
      return false;
    }
  });
}

export function upsertMachineryCostInSupabase(mc: MachineryCost): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('machinery_costs').upsert({
        id: mc.id,
        machine_id: mc.machineId,
        date: mc.date,
        financial_year: mc.financialYear,
        cost_category: mc.category,
        description: mc.description,
        vendor_name: mc.vendorName || '',
        amount: Number(mc.amount || 0),
        payment_mode: mc.paymentMode || 'Cash',
        bill_number: mc.billNumber || '',
        remarks: mc.remarks || '',
      });
      if (error) {
        reportError('Save machinery cost', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save machinery cost', e);
      return false;
    }
  });
}

export function upsertLabourInSupabase(labour: Labour): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('labours').upsert({
        id: labour.id,
        labour_code: labour.labourCode,
        name: labour.name,
        mobile: labour.mobile || '',
        role: labour.role || 'Worker',
        daily_wage: Number(labour.dailyWage || 0),
        joining_date: labour.joiningDate || null,
        status: labour.status || 'Active',
        remarks: labour.remarks || '',
      });
      if (error) {
        reportError('Save labour', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save labour', e);
      return false;
    }
  });
}

export function upsertLabourTransactionInSupabase(lt: LabourTransaction): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('labour_transactions').upsert({
        id: lt.id,
        labour_id: lt.labourId,
        date: lt.date,
        financial_year: lt.financialYear,
        entry_type: lt.entryType,
        amount: Number(lt.amount || 0),
        payment_mode: lt.paymentMode || 'Cash',
        remarks: lt.remarks || '',
      });
      if (error) {
        reportError('Save labour transaction', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save labour transaction', e);
      return false;
    }
  });
}

export function upsertGeneratedBillInSupabase(bill: GeneratedBill): Promise<boolean> {
  const existingLocal = readLocalGeneratedBills().filter((b) => b.id !== bill.id);
  writeLocalGeneratedBills([bill, ...existingLocal]);
  if (!isSupabaseConfigured) return Promise.resolve(true);
  return queueDbWrite(async () => {
    try {
      const basePayload = {
        id: bill.id,
        bill_number: bill.billNumber,
        bill_type: bill.billType,
        date: bill.date,
        buyer_name: bill.buyerName || '',
        bill_name: bill.billName || '',
        address: bill.address || '',
        gst_number: bill.gstNumber || '',
        contact_no: bill.contactNo || '',
        delivery_address: bill.deliveryAddress || '',
        gst_type: bill.gstType || 'IN-STATE',
        items: bill.items || [],
        total_quantity: Number(bill.totalQuantity || 0),
        subtotal: Number(bill.subtotal || 0),
        cgst_percent: Number(bill.cgstPercent || 0),
        cgst_amount: Number(bill.cgstAmount || 0),
        sgst_percent: Number(bill.sgstPercent || 0),
        sgst_amount: Number(bill.sgstAmount || 0),
        igst_percent: Number(bill.igstPercent || 0),
        igst_amount: Number(bill.igstAmount || 0),
        grand_total: Number(bill.grandTotal || 0),
        bank_branch: bill.bankBranch || '',
        cheque_no: bill.chequeNo || '',
        cheque_date: bill.chequeDate || '',
      };
      let { error } = await supabase.from('generated_bills').upsert({
        ...basePayload,
        round_off: Number(bill.roundOff || 0),
      });
      if (
        error &&
        (error.code === '42703' ||
          error.code === 'PGRST204' ||
          String(error.message || '').includes('round_off'))
      ) {
        const retry = await supabase.from('generated_bills').upsert(basePayload);
        error = retry.error;
      }
      if (error) {
        if (isMissingTableError(error)) {
          return true; // persisted in localStorage fallback until SQL migration runs
        }
        reportError('Save generated bill', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save generated bill', e);
      return false;
    }
  });
}

export function deleteGeneratedBillFromSupabase(id: string): Promise<boolean> {
  writeLocalGeneratedBills(readLocalGeneratedBills().filter((b) => b.id !== id));
  if (!isSupabaseConfigured) return Promise.resolve(true);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('generated_bills').delete().eq('id', id);
      if (error) {
        if (isMissingTableError(error)) return true;
        reportError('Delete generated bill', error);
        return false;
      }
      return true;
    } catch (err) {
      reportError('Delete generated bill', err);
      return false;
    }
  });
}

export function upsertAdjustmentInSupabase(adj: AdjustmentNote): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('adjustment_notes').upsert({
        id: adj.id,
        adjustment_number: adj.adjustmentNumber,
        date: adj.date,
        financial_year: adj.financialYear,
        party_id: adj.partyId,
        adjustment_type: adj.type,
        ledger_type: adj.referenceType === 'Purchase Bill' ? 'Payable' : 'Receivable',
        amount: adj.amount,
        reason: adj.reason,
      });
      if (error) {
        reportError('Save adjustment note', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save adjustment note', e);
      return false;
    }
  });
}

export function upsertStockAdjustmentInSupabase(
  sa: StockAdjustment,
  itemName: string
): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const { error } = await supabase.from('stock_adjustments').upsert({
        id: sa.id,
        adjustment_number: sa.adjustmentNumber,
        date: sa.date,
        item_type: sa.itemType,
        item_id: sa.itemId,
        item_name: itemName || sa.itemId,
        direction: sa.direction === 'Add' ? 'Add' : 'Subtract',
        quantity: sa.displayQty,
        unit: sa.displayUnit,
        quantity_normalized: sa.quantityNormalized,
        reason: sa.remarks || '',
      });
      if (error) {
        reportError('Save stock adjustment', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save stock adjustment', e);
      return false;
    }
  });
}

export function upsertSettingsInSupabase(settings: BusinessSettings): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  return queueDbWrite(async () => {
    try {
      const extraSettingsPayload: Partial<BusinessSettings> = {
        city: settings.city,
        state: settings.state,
        pinCode: settings.pinCode,
        inwardPrefix: settings.inwardPrefix,
        outwardPrefix: settings.outwardPrefix,
        productionPrefix: settings.productionPrefix,
        receiptPrefix: settings.receiptPrefix,
        paymentPrefix: settings.paymentPrefix,
        adjustmentPrefix: settings.adjustmentPrefix,
        defaultDeliveryPerson: settings.defaultDeliveryPerson,
        defaultFactoryAddress: settings.defaultFactoryAddress,
        defaultVehicleType: settings.defaultVehicleType,
        defaultPaymentTermsDays: settings.defaultPaymentTermsDays,
        materialUnits: settings.materialUnits,
        materialCategories: settings.materialCategories,
        productCategories: settings.productCategories,
        defaultMinRawStockKg: settings.defaultMinRawStockKg,
        defaultMinProductStock: settings.defaultMinProductStock,
        gstEnabled: settings.gstEnabled,
        defaultTaxPercent: settings.defaultTaxPercent,
        gstMode: settings.gstMode,
        paymentTerms: settings.paymentTerms,
        invoiceNotes: settings.invoiceNotes,
        branchName: settings.branchName,
        accountName: settings.accountName,
      };
      const baseSettingsPayload = {
        id: 'settings_default',
        company_name: settings.businessName,
        financial_year: settings.financialYear,
        invoice_prefix: settings.invoicePrefix || 'INV',
        purchase_prefix: settings.purchasePrefix || 'BILL',
        party_prefix: settings.partyPrefix || 'PRT',
        gstin: settings.gstin || '',
        pan: settings.gstin ? settings.gstin.slice(2, 12) : '',
        address: settings.factoryAddress ?? '',
        phone: settings.phone || '',
        email: settings.email || '',
        bank_name: settings.bankName || '',
        bank_account_no: settings.accountNumber || '',
        bank_ifsc: settings.ifscCode || '',
        product_units: settings.productUnits || ['PCS', 'Bricks', 'TON', 'NOS', 'KG'],
        payment_modes: settings.paymentModes || ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other'],
        updated_at: new Date().toISOString(),
      };
      try {
        localStorage.setItem('vr_erp_settings_ext_v1', JSON.stringify(extraSettingsPayload));
      } catch {
        // ignore
      }
      if (settings.machineCategories) {
        try {
          localStorage.setItem('vr_erp_machine_categories_v1', JSON.stringify(settings.machineCategories));
        } catch {
          // ignore
        }
      }
      if (settings.machineryCostCategories) {
        try {
          localStorage.setItem('vr_erp_machinery_cost_categories_v1', JSON.stringify(settings.machineryCostCategories));
        } catch {
          // ignore
        }
      }
      let { error } = await supabase.from('business_settings').upsert({
        ...baseSettingsPayload,
        extra_settings: extraSettingsPayload,
        ...(settings.machineCategories ? { machine_categories: settings.machineCategories } : {}),
        ...(settings.machineryCostCategories ? { machinery_cost_categories: settings.machineryCostCategories } : {}),
      });
      // Fallback if live DB doesn't have extra_settings / machine_categories / machinery_cost_categories columns yet
      if (
        error &&
        (error.code === '42703' ||
          error.code === 'PGRST204' ||
          String(error.message || '').includes('extra_settings') ||
          String(error.message || '').includes('machine_categories') ||
          String(error.message || '').includes('machinery_cost_categories'))
      ) {
        const retry = await supabase.from('business_settings').upsert(baseSettingsPayload);
        error = retry.error;
      }
      if (error) {
        reportError('Save settings', error);
        return false;
      }
      return true;
    } catch (e) {
      reportError('Save settings', e);
      return false;
    }
  });
}

// --------------------------------------------------------------------------
// MIGRATION HELPER: PUSH EXISTING LOCALSTORAGE DATA INTO EMPTY SUPABASE DB
// --------------------------------------------------------------------------
export async function syncAllLocalStateToSupabase(localState: ERPState): Promise<boolean> {
  if (!isSupabaseConfigured) return false;

  const hasLocalBusinessData =
    localState.companies.length +
      localState.parties.length +
      localState.partyAddresses.length +
      localState.rawMaterials.length +
      localState.products.length +
      localState.vehicles.length +
      localState.inwardTransactions.length +
      localState.purchaseBills.length +
      localState.productionTransactions.length +
      localState.outwardTransactions.length +
      localState.salesInvoices.length +
      localState.customerPayments.length +
      localState.supplierPayments.length +
      localState.adjustments.length +
      localState.vehicleExpenses.length +
      (localState.machines || []).length +
      (localState.machineryCosts || []).length +
      (localState.labours || []).length +
      (localState.labourTransactions || []).length +
      localState.stockAdjustments.length >
    0;

  if (!hasLocalBusinessData) return false;

  // Upload strictly in Foreign-Key dependency order
  for (const c of localState.companies) {
    await upsertCompanyInSupabase(c);
  }
  for (const p of localState.parties) {
    await upsertPartyInSupabase(p);
  }
  for (const addr of localState.partyAddresses) {
    await upsertPartyAddressInSupabase(addr);
  }
  for (const rm of localState.rawMaterials) {
    await upsertRawMaterialInSupabase(rm);
  }
  for (const pr of localState.products) {
    await upsertProductInSupabase(pr);
  }
  for (const v of localState.vehicles) {
    await upsertVehicleInSupabase(v);
  }
  for (const inw of localState.inwardTransactions) {
    const bill = localState.purchaseBills.find((b) => b.inwardTransactionId === inw.id);
    if (bill) {
      await upsertInwardAndBillInSupabase(inw, bill);
    }
  }
  for (const prod of localState.productionTransactions) {
    await upsertProductionInSupabase(prod);
  }
  for (const out of localState.outwardTransactions) {
    const inv = localState.salesInvoices.find((i) => i.outwardTransactionId === out.id);
    if (inv) {
      await upsertOutwardAndInvoiceInSupabase(out, inv);
    }
  }
  for (const cp of localState.customerPayments) {
    await upsertCustomerPaymentInSupabase(cp);
  }
  for (const sp of localState.supplierPayments) {
    await upsertSupplierPaymentInSupabase(sp);
  }
  for (const adj of localState.adjustments) {
    await upsertAdjustmentInSupabase(adj);
  }
  for (const ve of localState.vehicleExpenses) {
    await upsertVehicleExpenseInSupabase(ve);
  }
  for (const m of localState.machines || []) {
    await upsertMachineInSupabase(m);
  }
  for (const mc of localState.machineryCosts || []) {
    await upsertMachineryCostInSupabase(mc);
  }
  for (const lb of localState.labours || []) {
    await upsertLabourInSupabase(lb);
  }
  for (const lt of localState.labourTransactions || []) {
    await upsertLabourTransactionInSupabase(lt);
  }
  for (const gb of localState.generatedBills || []) {
    await upsertGeneratedBillInSupabase(gb);
  }
  for (const sa of localState.stockAdjustments) {
    const itemName =
      sa.itemType === 'RawMaterial'
        ? localState.rawMaterials.find((r) => r.id === sa.itemId)?.name || sa.itemId
        : localState.products.find((p) => p.id === sa.itemId)?.name || sa.itemId;
    await upsertStockAdjustmentInSupabase(sa, itemName);
  }
  await upsertSettingsInSupabase(localState.settings);
  return true;
}

// --------------------------------------------------------------------------
// HARD DELETE HELPERS FOR ADMIN SECURITY
// --------------------------------------------------------------------------
export function deleteRecordFromSupabase(tableName: string, id: string): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(true);
  return queueDbWrite(async () => {
    try {
      const { data, error } = await supabase.from(tableName).delete().eq('id', id).select('id');
      if (error) {
        reportError(`Delete from ${tableName}`, error);
        return false;
      }
      if (!data || data.length === 0) {
        // Verify whether row was absent vs blocked silently by an RLS policy
        const { data: remaining, error: checkErr } = await supabase
          .from(tableName)
          .select('id')
          .eq('id', id)
          .maybeSingle();
        if (!checkErr && remaining) {
          reportError(
            `Delete from ${tableName}`,
            new Error(`Database policy blocked deleting record ${id} from ${tableName}.`)
          );
          return false;
        }
      }
      return true;
    } catch (err) {
      reportError(`Delete from ${tableName}`, err);
      return false;
    }
  });
}
