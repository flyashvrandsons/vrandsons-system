export type PartyType = 'Customer' | 'Supplier' | 'Both';
export type StatusType = 'Active' | 'Inactive';
export type WeightUnit = 'KG' | 'TON';
export type PurchaseRateUnit = 'Per KG' | 'Per TON';
export type SalesRateUnit = 'Per Brick' | 'Per 1000 Bricks' | 'Per NOS' | 'Per TON' | 'Per KG';
export type VehicleType = 'Own' | 'Hired';
export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Aangadiyu' | 'Other' | string;
export type PaymentStatus = 'Paid' | 'Partial' | 'Unpaid' | 'Overdue';
export type VehicleExpenseCategory = 'Fuel' | 'Maintenance' | 'Repair' | 'Insurance' | 'Permit' | 'Manage' | 'Other';
export type AdjustmentType = 'Credit Note' | 'Debit Note';
export type GstMode = 'CGST_SGST' | 'IGST' | 'NONE';

export interface Company {
  id: string;
  companyCode: string;
  name: string;
  gstin?: string;
  phone?: string;
  email?: string;
  address?: string;
  city: string;
  state: string;
  pinCode?: string;
  notes?: string;
  status: StatusType;
  createdAt: string;
  isSampleData?: boolean;
}

export interface PartyAddress {
  id: string;
  partyId: string;
  addressName: string;
  fullAddress: string;
  city: string;
  state: string;
  pinCode: string;
  contactPerson: string;
  contactNumber: string;
  deliveryInstructions?: string;
  isDefault: boolean;
  isSampleData?: boolean;
}

export interface Party {
  id: string;
  partyCode: string;
  type: PartyType;
  companyId: string | null; // null represents "Other / No Company"
  partyName: string;
  contactPerson: string;
  mobile: string;
  alternateMobile?: string;
  email?: string;
  gstNumber?: string;
  city: string;
  state: string;
  pinCode: string;
  remarks?: string;
  status: StatusType;
  createdAt: string;
  isSampleData?: boolean;
}

export interface RawMaterial {
  id: string;
  code: string;
  name: string;
  category: string;
  preferredUnit: WeightUnit;
  openingStockKg: number;
  minStockKg: number;
  defaultRatePerTon: number;
  description?: string;
  status: StatusType;
  isSampleData?: boolean;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  category: string;
  description?: string;
  unit: string;
  openingStock: number;
  minStock: number;
  defaultSellingRate: number;
  defaultRateUnit: SalesRateUnit;
  status: StatusType;
  isSampleData?: boolean;
}

export interface InwardTransaction {
  id: string;
  inwardNumber: string;
  purchaseBillId: string;
  date: string; // YYYY-MM-DD
  financialYear: string;
  partyId: string;
  companyId: string | null;
  rawMaterialId: string;
  quantity: number;
  unit: WeightUnit;
  normalizedKg: number;
  purchaseRate: number;
  rateUnit: PurchaseRateUnit;
  subtotal: number;
  discount: number;
  freightCharges: number;
  taxPercent: number;
  taxAmount: number;
  finalAmount: number;
  paymentDueDate: string;
  vehicleType: VehicleType;
  vehicleId: string | null;
  vehicleNumber: string;
  driverName: string;
  challanNumber: string;
  factoryDeliveryAddress: string;
  deliveryPerson: string;
  remarks?: string;
  createdAt: string;
  isSampleData?: boolean;
}

export interface PurchaseBill {
  id: string;
  purchaseNumber: string;
  inwardTransactionId: string;
  date: string;
  dueDate: string;
  financialYear: string;
  partyId: string;
  companyId: string | null;
  rawMaterialId: string;
  quantity: number;
  unit: WeightUnit;
  normalizedKg: number;
  rate: number;
  rateUnit: PurchaseRateUnit;
  subtotal: number;
  discount: number;
  freightCharges: number;
  taxableAmount: number;
  taxPercent: number;
  gstMode: GstMode;
  cgst: number;
  sgst: number;
  igst: number;
  taxAmount: number;
  roundOff: number;
  finalAmount: number;
  challanNumber: string;
  vehicleNumber: string;
  remarks?: string;
  isSampleData?: boolean;
}

export interface ProductionTransaction {
  id: string;
  productionNumber: string;
  date: string;
  financialYear: string;
  batchNumber: string;
  rawMaterialId: string;
  rawMaterialConsumed: number;
  consumptionUnit: WeightUnit;
  normalizedConsumedKg: number;
  productId: string;
  totalManufactured: number;
  damagedRejected: number;
  netGoodBricks: number;
  remarks?: string;
  createdAt: string;
  isSampleData?: boolean;
}

export interface OutwardTransaction {
  id: string;
  outwardNumber: string;
  salesInvoiceId: string;
  date: string;
  financialYear: string;
  partyId: string;
  companyId: string | null;
  deliveryAddressId: string | null;
  productId: string;
  quantity: number;
  unit: string;
  sellingRate: number;
  rateUnit: SalesRateUnit;
  subtotal: number;
  discount: number;
  additionalCharges: number;
  taxPercent: number;
  taxAmount: number;
  finalAmount: number;
  paymentDueDate: string;
  vehicleType: VehicleType;
  vehicleId: string | null;
  vehicleNumber: string;
  driverName: string;
  challanNumber: string;
  deliveryPerson: string;
  remarks?: string;
  createdAt: string;
  isSampleData?: boolean;
}

export interface SalesInvoice {
  id: string;
  invoiceNumber: string;
  outwardTransactionId: string;
  date: string;
  dueDate: string;
  financialYear: string;
  partyId: string;
  companyId: string | null;
  deliveryAddressId: string | null;
  productId: string;
  quantity: number;
  unit: string;
  rate: number;
  rateUnit: SalesRateUnit;
  subtotal: number;
  discount: number;
  additionalCharges: number;
  taxableAmount: number;
  taxPercent: number;
  gstMode: GstMode;
  cgst: number;
  sgst: number;
  igst: number;
  taxAmount: number;
  roundOff: number;
  finalAmount: number;
  challanNumber: string;
  vehicleNumber: string;
  remarks?: string;
  isSampleData?: boolean;
}

export interface InvoiceAllocation {
  invoiceId: string;
  amount: number;
}

export interface PurchaseBillAllocation {
  purchaseBillId: string;
  amount: number;
}

export interface CustomerPayment {
  id: string;
  receiptNumber: string;
  date: string;
  financialYear: string;
  partyId: string;
  amount: number;
  paymentMode: PaymentMode;
  referenceNumber?: string;
  isAdvance: boolean;
  allocations: InvoiceAllocation[];
  remarks?: string;
  createdAt: string;
  isSampleData?: boolean;
}

export interface SupplierPayment {
  id: string;
  paymentNumber: string;
  date: string;
  financialYear: string;
  partyId: string;
  amount: number;
  paymentMode: PaymentMode;
  referenceNumber?: string;
  isAdvance: boolean;
  allocations: PurchaseBillAllocation[];
  remarks?: string;
  createdAt: string;
  isSampleData?: boolean;
}

export interface AdjustmentNote {
  id: string;
  adjustmentNumber: string;
  date: string;
  financialYear: string;
  partyId: string;
  type: AdjustmentType;
  referenceType: 'Sales Invoice' | 'Purchase Bill' | 'General';
  referenceId: string | null;
  amount: number;
  reason: string;
  remarks?: string;
  createdAt: string;
  isSampleData?: boolean;
}

export interface Vehicle {
  id: string;
  vehicleCode: string;
  vehicleName: string;
  vehicleNumber: string;
  owner: string;
  type: VehicleType;
  purchaseCost: number;
  additionalCost: number;
  remarks?: string;
  status: 'Active' | 'Maintenance' | 'Inactive';
  isSampleData?: boolean;
}

export interface VehicleExpense {
  id: string;
  date: string;
  financialYear: string;
  vehicleId: string;
  category: VehicleExpenseCategory;
  description: string;
  amount: number;
  remarks?: string;
  isSampleData?: boolean;
}

export type MachineryCostCategory = string;

export interface Machine {
  id: string;
  machineCode: string;
  machineName: string;
  category: string;
  serialNumber?: string;
  manufacturer?: string;
  purchaseDate: string;
  purchaseCost: number;
  installationCost: number;
  status: 'Active' | 'Maintenance' | 'Inactive';
  remarks?: string;
  createdAt?: string;
}

export interface MachineryCost {
  id: string;
  machineId: string;
  date: string;
  financialYear: string;
  category: MachineryCostCategory;
  description: string;
  vendorName?: string;
  amount: number;
  paymentMode: PaymentMode;
  billNumber?: string;
  remarks?: string;
  createdAt?: string;
}

export interface StockAdjustment {
  id: string;
  adjustmentNumber: string;
  date: string;
  itemType: 'RawMaterial' | 'Product';
  itemId: string;
  direction: 'Add' | 'Deduct';
  quantityNormalized: number; // KG for raw material, Bricks for product
  displayQty: number;
  displayUnit: string;
  remarks: string;
  isSampleData?: boolean;
}

export interface BusinessSettings {
  businessName: string;
  tagline: string;
  factoryAddress: string;
  city: string;
  state: string;
  pinCode: string;
  phone: string;
  email: string;
  gstin: string;
  gstEnabled: boolean;
  defaultTaxPercent: number;
  gstMode: GstMode;
  financialYear: string;
  paymentTerms: string;
  invoiceNotes: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscCode: string;
  branchName: string;
  // Prefixes
  inwardPrefix: string;
  outwardPrefix: string;
  productionPrefix: string;
  purchasePrefix: string;
  invoicePrefix: string;
  receiptPrefix: string;
  paymentPrefix: string;
  adjustmentPrefix: string;
  partyPrefix: string;
  // Inventory configs
  materialUnits: string[];
  productUnits: string[];
  materialCategories: string[];
  productCategories: string[];
  machineCategories?: string[];
  machineryCostCategories?: string[];
  paymentModes: string[];
  defaultMinRawStockKg: number;
  defaultMinProductStock: number;
  // Operational defaults
  defaultFactoryAddress: string;
  defaultDeliveryPerson: string;
  defaultVehicleType: VehicleType;
  defaultPaymentTermsDays: number;
}

export interface ERPState {
  companies: Company[];
  parties: Party[];
  partyAddresses: PartyAddress[];
  rawMaterials: RawMaterial[];
  products: Product[];
  inwardTransactions: InwardTransaction[];
  purchaseBills: PurchaseBill[];
  productionTransactions: ProductionTransaction[];
  outwardTransactions: OutwardTransaction[];
  salesInvoices: SalesInvoice[];
  customerPayments: CustomerPayment[];
  supplierPayments: SupplierPayment[];
  adjustments: AdjustmentNote[];
  vehicles: Vehicle[];
  vehicleExpenses: VehicleExpense[];
  machines: Machine[];
  machineryCosts: MachineryCost[];
  labours: Labour[];
  labourTransactions: LabourTransaction[];
  generatedBills: GeneratedBill[];
  loginLogs: LoginLog[];
  stockAdjustments: StockAdjustment[];
  settings: BusinessSettings;
}

export interface LoginLog {
  id: string;
  userId?: string;
  userName: string;
  userEmail: string;
  ipAddress: string;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  city?: string;
  region?: string;
  country?: string;
  browser: string;
  os: string;
  deviceType: string;
  userAgent: string;
  loginMethod: string;
  loggedInAt: string; // ISO timestamp
}

export type GeneratedBillType = 'TAX INVOICE' | 'RETAIL INVOICE' | 'OTHER INVOICE';
export type GeneratedBillGstType = 'IN-STATE' | 'OUT-STATE' | 'NONE';

export interface GeneratedBillItem {
  id: string;
  productName: string;
  hsnCode?: string;
  quantity: number;
  rate: number;
  total: number;
}

export interface GeneratedBill {
  id: string;
  billNumber: string;
  billType: GeneratedBillType;
  date: string; // YYYY-MM-DD
  buyerName: string;
  billName: string;
  address: string;
  gstNumber: string;
  contactNo: string;
  deliveryAddress: string;
  gstType: GeneratedBillGstType;
  items: GeneratedBillItem[];
  totalQuantity: number;
  subtotal: number;
  cgstPercent: number;
  cgstAmount: number;
  sgstPercent: number;
  sgstAmount: number;
  igstPercent: number;
  igstAmount: number;
  roundOff?: number;
  grandTotal: number;
  bankBranch: string;
  chequeNo: string;
  chequeDate: string;
  createdAt?: string;
}

export type LabourEntryType = 'DAILY_PAY' | 'UDHAR_GIVEN' | 'UDHAR_REPAID';

export interface Labour {
  id: string;
  labourCode: string;
  name: string;
  mobile?: string;
  role: string;
  dailyWage: number;
  joiningDate?: string;
  status: StatusType;
  remarks?: string;
  createdAt?: string;
}

export interface LabourTransaction {
  id: string;
  labourId: string;
  date: string; // YYYY-MM-DD
  financialYear: string;
  entryType: LabourEntryType;
  amount: number;
  paymentMode: PaymentMode;
  remarks?: string;
  createdAt?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
