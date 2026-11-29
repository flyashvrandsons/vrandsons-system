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
  StockAdjustment,
  BusinessSettings,
} from '../types/erp';

// Load full state from Supabase
export async function loadERPStateFromSupabase(): Promise<Partial<ERPState> | null> {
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
    ]);

    const parties: Party[] = (partiesRes.data || []).map((p: any) => ({
      id: p.id,
      partyCode: p.party_code,
      partyName: p.name,
      contactPerson: p.contact_person || '',
      mobile: p.mobile,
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

    const partyAddresses: PartyAddress[] = (addressesRes.data || []).map((a: any) => ({
      id: a.id,
      partyId: a.party_id,
      addressName: a.label || 'Main Office / Site',
      fullAddress: a.address_line,
      city: a.city || '',
      state: a.state || 'Gujarat',
      pinCode: a.pin_code || '',
      contactPerson: '',
      contactNumber: '',
      isDefault: Boolean(a.is_default),
    }));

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

    const rawMaterials: RawMaterial[] = (rawMaterialsRes.data || []).map((r: any) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category || 'Flyash',
      preferredUnit: r.default_unit || 'TON',
      openingStockKg: Number(r.opening_stock_kg) || 0,
      minStockKg: Number(r.min_stock_kg) || 0,
      defaultRatePerTon: Number(r.standard_rate_per_kg) * 1000 || 0,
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

    const vehicles: Vehicle[] = (vehiclesRes.data || []).map((v: any) => ({
      id: v.id,
      vehicleCode: v.vehicle_code,
      vehicleName: v.vehicle_number,
      vehicleNumber: v.vehicle_number,
      owner: v.owner_name || 'Self',
      type: v.vehicle_type === 'OWN' ? 'Own' : 'Hired',
      purchaseCost: 0,
      additionalCost: 0,
      remarks: v.remarks || '',
      status: v.is_active ? 'Active' : 'Inactive',
    }));

    const inwardTransactions: InwardTransaction[] = (inwardRes.data || []).map((i: any) => ({
      id: i.id,
      inwardNumber: i.inward_number,
      purchaseBillId: '',
      date: i.date,
      financialYear: i.financial_year,
      partyId: i.party_id,
      companyId: null,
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
      paymentDueDate: i.date,
      vehicleType: i.vehicle_type,
      vehicleId: i.vehicle_id || null,
      vehicleNumber: i.vehicle_number || '',
      driverName: i.driver_name || '',
      challanNumber: i.challan_number || '',
      factoryDeliveryAddress: i.factory_delivery_address || '',
      deliveryPerson: i.delivery_person || '',
      tripNo: i.trip_no ? Number(i.trip_no) : undefined,
      bookNo: i.book_no || undefined,
      inwardSlipNo: i.inward_slip_no || '',
      loadingCharges: Number(i.loading_charges) || 0,
      remarks: i.remarks || '',
      createdAt: i.created_at?.slice(0, 10) || i.date,
    }));

    const purchaseBills: PurchaseBill[] = (billsRes.data || []).map((b: any) => ({
      id: b.id,
      purchaseNumber: b.bill_number,
      inwardTransactionId: b.inward_id,
      date: b.date,
      dueDate: b.due_date,
      financialYear: b.financial_year,
      partyId: b.party_id,
      companyId: null,
      rawMaterialId: '',
      quantity: 0,
      unit: 'TON',
      normalizedKg: 0,
      rate: 0,
      rateUnit: 'Per TON',
      subtotal: Number(b.gross_amount),
      discount: Number(b.discount),
      freightCharges: Number(b.freight_charges),
      taxableAmount: Number(b.taxable_amount),
      taxPercent: Number(b.tax_percent),
      gstMode: b.gst_mode === 'IGST' ? 'IGST' : b.gst_mode === 'NONE' ? 'NONE' : 'CGST_SGST',
      cgst: Number(b.cgst),
      sgst: Number(b.sgst),
      igst: Number(b.igst),
      taxAmount: Number(b.cgst) + Number(b.sgst) + Number(b.igst),
      roundOff: 0,
      finalAmount: Number(b.total_amount),
      challanNumber: '',
      vehicleNumber: '',
      remarks: '',
    }));

    const productionTransactions: ProductionTransaction[] = (productionRes.data || []).map((p: any) => ({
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
    }));

    const outwardTransactions: OutwardTransaction[] = (outwardRes.data || []).map((o: any) => ({
      id: o.id,
      outwardNumber: o.dispatch_number,
      salesInvoiceId: '',
      date: o.date,
      financialYear: o.financial_year,
      partyId: o.party_id,
      deliveryAddressId: o.delivery_address_id || null,
      companyId: null,
      productId: o.product_id,
      quantity: Number(o.quantity),
      unit: o.unit || 'PCS',
      sellingRate: Number(o.selling_rate),
      rateUnit: o.rate_unit || 'Per Brick',
      subtotal: Number(o.gross_amount),
      discount: Number(o.discount),
      additionalCharges: Number(o.additional_charges), // Loading Cost
      taxPercent: Number(o.tax_percent),
      taxAmount: Number(o.cgst) + Number(o.sgst) + Number(o.igst),
      finalAmount: Number(o.total_amount),
      paymentDueDate: o.date,
      vehicleType: o.vehicle_type,
      vehicleId: o.vehicle_id || null,
      vehicleNumber: o.vehicle_number || '',
      driverName: o.driver_name || '',
      challanNumber: o.challan_number || '',
      deliveryPerson: o.delivery_person || '',
      tripNo: o.trip_no ? Number(o.trip_no) : undefined,
      bookNo: o.book_no || undefined,
      outwardSlipNo: o.outward_slip_no || '',
      remarks: o.remarks || '',
      createdAt: o.created_at?.slice(0, 10) || o.date,
    }));

    const salesInvoices: SalesInvoice[] = (invoicesRes.data || []).map((inv: any) => ({
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      outwardTransactionId: inv.outward_id,
      date: inv.date,
      dueDate: inv.due_date,
      financialYear: inv.financial_year,
      partyId: inv.party_id,
      deliveryAddressId: inv.delivery_address_id || null,
      companyId: null,
      productId: '',
      quantity: 0,
      unit: 'PCS',
      rate: 0,
      rateUnit: 'Per Brick',
      subtotal: Number(inv.gross_amount),
      discount: Number(inv.discount),
      additionalCharges: Number(inv.additional_charges),
      taxableAmount: Number(inv.taxable_amount),
      taxPercent: Number(inv.tax_percent),
      gstMode: inv.gst_mode === 'IGST' ? 'IGST' : inv.gst_mode === 'NONE' ? 'NONE' : 'CGST_SGST',
      cgst: Number(inv.cgst),
      sgst: Number(inv.sgst),
      igst: Number(inv.igst),
      taxAmount: Number(inv.cgst) + Number(inv.sgst) + Number(inv.igst),
      roundOff: 0,
      finalAmount: Number(inv.total_amount),
      challanNumber: '',
      vehicleNumber: '',
      remarks: '',
    }));

    const customerPayments: CustomerPayment[] = (customerPaymentsRes.data || []).map((cp: any) => ({
      id: cp.id,
      receiptNumber: cp.receipt_number,
      date: cp.date,
      financialYear: cp.financial_year,
      partyId: cp.party_id,
      amount: Number(cp.amount),
      paymentMode: cp.payment_mode,
      referenceNumber: cp.reference_number || '',
      isAdvance: false,
      allocations: cp.allocations || [],
      remarks: cp.notes || '',
      createdAt: cp.created_at?.slice(0, 10) || cp.date,
    }));

    const supplierPayments: SupplierPayment[] = (supplierPaymentsRes.data || []).map((sp: any) => ({
      id: sp.id,
      paymentNumber: sp.payment_number,
      date: sp.date,
      financialYear: sp.financial_year,
      partyId: sp.party_id,
      amount: Number(sp.amount),
      paymentMode: sp.payment_mode,
      referenceNumber: sp.reference_number || '',
      isAdvance: false,
      allocations: sp.allocations || [],
      remarks: sp.notes || '',
      createdAt: sp.created_at?.slice(0, 10) || sp.date,
    }));

    const adjustments: AdjustmentNote[] = (adjustmentsRes.data || []).map((adj: any) => ({
      id: adj.id,
      adjustmentNumber: adj.adjustment_number,
      date: adj.date,
      financialYear: adj.financial_year,
      partyId: adj.party_id,
      type: adj.adjustment_type === 'Debit Note' ? 'Debit Note' : 'Credit Note',
      referenceType: 'General',
      referenceId: null,
      amount: Number(adj.amount),
      reason: adj.reason,
      createdAt: adj.created_at?.slice(0, 10) || adj.date,
    }));

    const vehicleExpenses: VehicleExpense[] = (vehicleExpensesRes.data || []).map((ve: any) => ({
      id: ve.id,
      vehicleId: ve.vehicle_id,
      date: ve.date,
      financialYear: ve.financial_year,
      category: ve.expense_category,
      description: ve.remarks || ve.expense_category,
      amount: Number(ve.amount),
      remarks: ve.remarks || '',
    }));

    const stockAdjustments: StockAdjustment[] = (stockAdjustmentsRes.data || []).map((sa: any) => ({
      id: sa.id,
      adjustmentNumber: sa.adjustment_number,
      date: sa.date,
      itemType: sa.item_type,
      itemId: sa.item_id,
      direction: sa.direction === 'Add' ? 'Add' : 'Deduct',
      quantityNormalized: Number(sa.quantity_normalized),
      displayQty: Number(sa.quantity),
      displayUnit: sa.unit,
      remarks: sa.reason || '',
    }));

    let settings: any = undefined;
    if (settingsRes.data && settingsRes.data[0]) {
      const s = settingsRes.data[0];
      settings = {
        businessName: s.company_name || 'V R and Sons',
        financialYear: s.financial_year || 'FY 2026-27',
        gstin: s.gstin || '',
        factoryAddress: s.address || '',
        phone: s.phone || '',
        email: s.email || '',
        bankName: s.bank_name || '',
        accountNumber: s.bank_account_no || '',
        ifscCode: s.bank_ifsc || '',
        paymentModes: s.payment_modes || ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other'],
      };
    }

    return {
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
      stockAdjustments,
      tripVouchers: [],
      ...(settings ? { settings: settings as any } : {}),
    };
  } catch (error) {
    console.error('Failed to load state from Supabase:', error);
    return null;
  }
}

// --------------------------------------------------------------------------
// UPSERT / SAVE HELPERS
// --------------------------------------------------------------------------

export async function upsertCompanyInSupabase(company: Company) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('companies').upsert({
      id: company.id,
      company_code: company.companyCode,
      name: company.name,
      gstin: company.gstin || '',
      pan: (company as any).pan || '',
      address: company.address || '',
      city: company.city,
      state: company.state,
      pin_code: company.pinCode || '',
      phone: company.phone || '',
      email: company.email || '',
    });
  } catch (e) {
    console.error('upsertCompanyInSupabase error:', e);
  }
}

export async function upsertPartyInSupabase(party: Party) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('parties').upsert({
      id: party.id,
      party_code: party.partyCode,
      name: party.partyName,
      contact_person: party.contactPerson,
      mobile: party.mobile,
      alternate_mobile: party.alternateMobile || '',
      email: party.email || '',
      gstin: party.gstNumber || '',
      party_type: party.type === 'Customer' ? 'CUSTOMER' : party.type === 'Supplier' ? 'SUPPLIER' : 'BOTH',
      company_id: party.companyId || null,
      city: party.city,
      state: party.state,
      pin_code: party.pinCode,
      remarks: party.remarks || '',
    });
  } catch (e) {
    console.error('upsertPartyInSupabase error:', e);
  }
}

export async function upsertPartyAddressInSupabase(addr: PartyAddress) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('party_addresses').upsert({
      id: addr.id,
      party_id: addr.partyId,
      label: addr.addressName,
      address_line: addr.fullAddress,
      city: addr.city,
      state: addr.state,
      pin_code: addr.pinCode,
      is_default: addr.isDefault,
    });
  } catch (e) {
    console.error('upsertPartyAddressInSupabase error:', e);
  }
}

export async function upsertRawMaterialInSupabase(rm: RawMaterial) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('raw_materials').upsert({
      id: rm.id,
      code: rm.code,
      name: rm.name,
      category: rm.category,
      default_unit: rm.preferredUnit,
      opening_stock_kg: rm.openingStockKg,
      min_stock_kg: rm.minStockKg,
      standard_rate_per_kg: rm.defaultRatePerTon / 1000,
      is_active: rm.status === 'Active',
      remarks: rm.description || '',
    });
  } catch (e) {
    console.error('upsertRawMaterialInSupabase error:', e);
  }
}

export async function upsertProductInSupabase(product: Product) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('products').upsert({
      id: product.id,
      code: product.code,
      name: product.name,
      default_unit: product.unit,
      opening_stock: product.openingStock,
      min_stock: product.minStock,
      standard_sales_rate: product.defaultSellingRate,
      is_active: product.status === 'Active',
      remarks: product.description || '',
    });
  } catch (e) {
    console.error('upsertProductInSupabase error:', e);
  }
}

export async function upsertVehicleInSupabase(v: Vehicle) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('vehicles').upsert({
      id: v.id,
      vehicle_code: v.vehicleCode,
      vehicle_number: v.vehicleNumber,
      vehicle_type: v.type === 'Own' ? 'OWN' : 'MARKET',
      capacity_tons: 0,
      owner_name: v.owner,
      is_active: v.status === 'Active',
      remarks: v.remarks || '',
    });
  } catch (e) {
    console.error('upsertVehicleInSupabase error:', e);
  }
}

export async function upsertInwardAndBillInSupabase(inward: InwardTransaction, bill: PurchaseBill) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('inward_transactions').upsert({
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
      challan_number: inward.challanNumber,
      vehicle_type: inward.vehicleType,
      vehicle_id: inward.vehicleId,
      vehicle_number: inward.vehicleNumber,
      driver_name: inward.driverName,
      factory_delivery_address: inward.factoryDeliveryAddress,
      delivery_person: inward.deliveryPerson,
      trip_no: inward.tripNo || null,
      book_no: inward.bookNo || null,
      inward_slip_no: inward.inwardSlipNo || '',
      loading_charges: inward.loadingCharges || 0,
      remarks: inward.remarks || '',
    });

    await supabase.from('purchase_bills').upsert({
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
  } catch (e) {
    console.error('upsertInwardAndBillInSupabase error:', e);
  }
}

export async function upsertProductionInSupabase(p: ProductionTransaction) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('production_transactions').upsert({
      id: p.id,
      batch_number: p.batchNumber,
      date: p.date,
      financial_year: p.financialYear,
      raw_material_id: p.rawMaterialId || null,
      raw_material_consumed: p.rawMaterialConsumed,
      consumption_unit: p.consumptionUnit,
      normalized_consumed_kg: p.normalizedConsumedKg,
      product_id: p.productId,
      total_manufactured: p.totalManufactured,
      net_good_bricks: p.netGoodBricks,
      damaged_rejected: p.damagedRejected,
      remarks: p.remarks || '',
    });
  } catch (e) {
    console.error('upsertProductionInSupabase error:', e);
  }
}

export async function upsertOutwardAndInvoiceInSupabase(outward: OutwardTransaction, invoice: SalesInvoice) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('outward_transactions').upsert({
      id: outward.id,
      dispatch_number: outward.outwardNumber,
      date: outward.date,
      financial_year: outward.financialYear,
      party_id: outward.partyId,
      delivery_address_id: outward.deliveryAddressId,
      product_id: outward.productId,
      quantity: outward.quantity,
      unit: outward.unit,
      selling_rate: outward.sellingRate,
      rate_unit: outward.rateUnit,
      gross_amount: outward.subtotal,
      discount: outward.discount,
      additional_charges: outward.additionalCharges, // Loading Cost
      taxable_amount: invoice.taxableAmount,
      gst_mode: invoice.gstMode,
      tax_percent: outward.taxPercent,
      cgst: invoice.cgst,
      sgst: invoice.sgst,
      igst: invoice.igst,
      total_amount: outward.finalAmount,
      challan_number: outward.challanNumber,
      trip_no: outward.tripNo || null,
      book_no: outward.bookNo || null,
      outward_slip_no: outward.outwardSlipNo || '',
      vehicle_type: outward.vehicleType,
      vehicle_id: outward.vehicleId,
      vehicle_number: outward.vehicleNumber,
      driver_name: outward.driverName,
      delivery_person: outward.deliveryPerson,
      remarks: outward.remarks || '',
    });

    await supabase.from('sales_invoices').upsert({
      id: invoice.id,
      invoice_number: invoice.invoiceNumber,
      outward_id: outward.id,
      date: invoice.date,
      due_date: invoice.dueDate,
      financial_year: invoice.financialYear,
      party_id: invoice.partyId,
      delivery_address_id: invoice.deliveryAddressId,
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
  } catch (e) {
    console.error('upsertOutwardAndInvoiceInSupabase error:', e);
  }
}

export async function upsertCustomerPaymentInSupabase(cp: CustomerPayment) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('customer_payments').upsert({
      id: cp.id,
      receipt_number: cp.receiptNumber,
      date: cp.date,
      financial_year: cp.financialYear,
      party_id: cp.partyId,
      amount: cp.amount,
      payment_mode: cp.paymentMode,
      reference_number: cp.referenceNumber || '',
      notes: cp.remarks || '',
      allocations: cp.allocations,
    });
  } catch (e) {
    console.error('upsertCustomerPaymentInSupabase error:', e);
  }
}

export async function upsertSupplierPaymentInSupabase(sp: SupplierPayment) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('supplier_payments').upsert({
      id: sp.id,
      payment_number: sp.paymentNumber,
      date: sp.date,
      financial_year: sp.financialYear,
      party_id: sp.partyId,
      amount: sp.amount,
      payment_mode: sp.paymentMode,
      reference_number: sp.referenceNumber || '',
      notes: sp.remarks || '',
      allocations: sp.allocations,
    });
  } catch (e) {
    console.error('upsertSupplierPaymentInSupabase error:', e);
  }
}

export async function upsertVehicleExpenseInSupabase(ve: VehicleExpense) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('vehicle_expenses').upsert({
      id: ve.id,
      vehicle_id: ve.vehicleId,
      date: ve.date,
      financial_year: ve.financialYear,
      expense_category: ve.category,
      amount: ve.amount,
      remarks: ve.remarks || ve.description,
    });
  } catch (e) {
    console.error('upsertVehicleExpenseInSupabase error:', e);
  }
}

export async function upsertAdjustmentInSupabase(adj: AdjustmentNote) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('adjustment_notes').upsert({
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
  } catch (e) {
    console.error('upsertAdjustmentInSupabase error:', e);
  }
}

export async function upsertSettingsInSupabase(settings: BusinessSettings) {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('business_settings').upsert({
      id: 'settings_default',
      company_name: settings.businessName,
      financial_year: settings.financialYear,
      gstin: settings.gstin,
      pan: settings.gstin ? settings.gstin.slice(2, 12) : '',
      address: settings.factoryAddress,
      phone: settings.phone,
      email: settings.email,
      bank_name: settings.bankName,
      bank_account_no: settings.accountNumber,
      bank_ifsc: settings.ifscCode,
      payment_modes: settings.paymentModes || ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Aangadiyu', 'Other'],
      updated_at: new Date().toISOString(),
    });
  } catch (e) {
    console.error('upsertSettingsInSupabase error:', e);
  }
}

// --------------------------------------------------------------------------
// HARD DELETE HELPERS FOR ADMIN SECURITY
// --------------------------------------------------------------------------
export async function deleteRecordFromSupabase(tableName: string, id: string): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  try {
    const { error } = await supabase.from(tableName).delete().eq('id', id);
    if (error) {
      console.error(`Supabase delete error on ${tableName}:`, error);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Exception during delete from ${tableName}:`, err);
    return false;
  }
}
