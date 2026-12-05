export type PartyType = 'Customer' | 'Supplier' | 'Both';
export type StatusType = 'Active' | 'Inactive';
export type WeightUnit = 'KG' | 'TON' | 'NOS' | 'PCS' | 'Bricks' | string;
export type PurchaseRateUnit = 'Per KG' | 'Per TON' | 'Per Unit' | 'Per NOS';
export type SalesRateUnit = 'Per Brick' | 'Per 1000 Bricks' | 'Per NOS' | 'Per TON' | 'Per KG' | 'Per Unit';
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
  isSelf?: boolean;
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

export type MachineryCostCategory =
  | 'Maintenance'
  | 'Repair'
  | 'Spare Parts'
  | 'Service'
  | 'Electrical'
  | 'Oil & Lubrication'
  | 'Overhaul'
  | 'Installation'
  | 'Other';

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

export interface Driver {
  id: string;
  driverCode: string;
  name: string;
  mobile?: string;
  licenseNumber?: string;
  status: StatusType;
  remarks?: string;
  createdAt?: string;
}

export interface TripExpenseTopic {
  id: string;
  name: string;
}

export interface TripExpenseLine {
  id: string;
  tripId: string;
  lineNo: number;
  expenseTopic: string;
  amount: number;
  remark?: string;
  partyId: string | null;
  paymentMode: PaymentMode;
}

export interface TripEntry {
  id: string;
  bookNo: string; // e.g. '26-27'
  tripNo: number; // starts from 1 -> displayed 001
  inwardSlipNo: string;
  outwardSlipNo: string;
  vehicleId: string | null;
  vehicleNumber: string;
  driverId: string | null;
  driverName: string;
  // Inward (Supplier / Pickup)
  supplierPartyId: string;
  inwardDate: string;
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  inwardRate: number;
  loadingCharges: number;
  inwardTotal: number;
  inwardPaymentMode: PaymentMode;
  // Outward (Customer / Drop)
  customerPartyId: string;
  outwardDate: string;
  outwardRate: number;
  outwardTotal: number;
  outwardPaymentMode: PaymentMode;
  outwardRemarks?: string;
  // Linked Totals & Accounting References
  totalExpense: number;
  expenses: TripExpenseLine[];
  purchaseBillId?: string;
  inwardTxId?: string;
  salesInvoiceId?: string;
  outwardTxId?: string;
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
  drivers: Driver[];
  tripExpenseTopics: TripExpenseTopic[];
  tripEntries: TripEntry[];
  stockAdjustments: StockAdjustment[];
  settings: BusinessSettings;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
