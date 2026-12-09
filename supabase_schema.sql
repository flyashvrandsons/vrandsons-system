-- ==============================================================================
-- FLYASH BRICKS ERP - COMPLETE SUPABASE POSTGRESQL SCHEMA
-- Ready for 1-click execution in Supabase SQL Editor
-- ==============================================================================

-- Enable UUID extension if needed
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. BUSINESS SETTINGS
CREATE TABLE IF NOT EXISTS business_settings (
    id TEXT PRIMARY KEY DEFAULT 'settings_default',
    financial_year TEXT NOT NULL DEFAULT 'FY 2026-27',
    invoice_prefix TEXT NOT NULL DEFAULT 'INV',
    purchase_prefix TEXT NOT NULL DEFAULT 'BILL',
    challan_prefix TEXT NOT NULL DEFAULT 'CHL',
    party_prefix TEXT NOT NULL DEFAULT 'PRT',
    company_name TEXT NOT NULL DEFAULT 'Flyash Bricks',
    gstin TEXT DEFAULT '',
    pan TEXT DEFAULT '',
    address TEXT DEFAULT 'Plot 42, GIDC Dahej, Bharuch, Gujarat - 392130',
    phone TEXT DEFAULT '+91 98765 43210',
    email TEXT DEFAULT 'contact@flyashbricks.in',
    bank_name TEXT DEFAULT 'State Bank of India',
    bank_account_no TEXT DEFAULT '38920192831',
    bank_ifsc TEXT DEFAULT 'SBIN0001234',
    upi_id TEXT DEFAULT 'flyashbricks@sbi',
    product_units JSONB DEFAULT '["PCS", "Bricks", "TON", "NOS", "KG"]'::jsonb,
    sales_rate_units JSONB DEFAULT '["Per 1000 Bricks", "Per Brick", "Per NOS", "Per TON", "Per KG"]'::jsonb,
    purchase_rate_units JSONB DEFAULT '["Per TON", "Per MT", "Per Brass", "Per KG"]'::jsonb,
    payment_modes JSONB DEFAULT '["Bank Transfer", "Cash", "UPI", "Cheque", "Aangadiyu", "Other"]'::jsonb,
    vehicle_expense_categories JSONB DEFAULT '["Fuel", "Maintenance", "Driver Allowance", "Toll", "Insurance", "RTO", "Tyre", "Manage", "Other"]'::jsonb,
    machine_categories JSONB DEFAULT '["Brick Press", "Pan Mixer", "Conveyor Belt", "Loader / JCB", "Generator / DG", "Curing / Boiler", "Electrical Panel", "Other"]'::jsonb,
    machinery_cost_categories JSONB DEFAULT '["Maintenance", "Repair", "Spare Parts", "Service", "Electrical", "Oil & Lubrication", "Overhaul", "Installation", "Other"]'::jsonb,
    extra_settings JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Insert default settings if not exists
INSERT INTO business_settings (id, financial_year, company_name)
VALUES ('settings_default', 'FY 2026-27', 'Flyash Bricks')
ON CONFLICT (id) DO NOTHING;

-- 2. COMPANIES
CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY,
    company_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    gstin TEXT DEFAULT '',
    pan TEXT DEFAULT '',
    address TEXT DEFAULT '',
    city TEXT DEFAULT '',
    state TEXT DEFAULT 'Gujarat',
    pin_code TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    email TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. PARTIES
CREATE TABLE IF NOT EXISTS parties (
    id TEXT PRIMARY KEY,
    party_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    contact_person TEXT DEFAULT '',
    mobile TEXT NOT NULL,
    alternate_mobile TEXT DEFAULT '',
    email TEXT DEFAULT '',
    gstin TEXT DEFAULT '',
    pan TEXT DEFAULT '',
    party_type TEXT NOT NULL CHECK (party_type IN ('CUSTOMER', 'SUPPLIER', 'BOTH')),
    company_id TEXT REFERENCES companies(id) ON DELETE SET NULL,
    city TEXT NOT NULL DEFAULT 'Bharuch',
    state TEXT NOT NULL DEFAULT 'Gujarat',
    pin_code TEXT DEFAULT '',
    credit_limit NUMERIC DEFAULT 0,
    payment_terms_days INTEGER DEFAULT 15,
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. PARTY ADDRESSES
CREATE TABLE IF NOT EXISTS party_addresses (
    id TEXT PRIMARY KEY,
    party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
    label TEXT NOT NULL DEFAULT 'Main Office / Site',
    address_line TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Bharuch',
    state TEXT NOT NULL DEFAULT 'Gujarat',
    pin_code TEXT DEFAULT '',
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. RAW MATERIALS
CREATE TABLE IF NOT EXISTS raw_materials (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Flyash',
    default_unit TEXT NOT NULL DEFAULT 'TON',
    opening_stock_kg NUMERIC NOT NULL DEFAULT 0,
    min_stock_kg NUMERIC NOT NULL DEFAULT 0,
    standard_rate_per_kg NUMERIC NOT NULL DEFAULT 0,
    current_stock_kg NUMERIC NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    remarks TEXT DEFAULT ''
);

-- 6. PRODUCTS (FINISHED GOODS)
CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    default_unit TEXT NOT NULL DEFAULT 'PCS',
    opening_stock NUMERIC NOT NULL DEFAULT 0,
    min_stock NUMERIC NOT NULL DEFAULT 0,
    standard_sales_rate NUMERIC NOT NULL DEFAULT 0,
    current_stock NUMERIC NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    remarks TEXT DEFAULT ''
);

-- 7. VEHICLES
CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    vehicle_code TEXT UNIQUE NOT NULL,
    vehicle_number TEXT UNIQUE NOT NULL,
    vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('OWN', 'MARKET', 'CONTRACTOR')),
    capacity_tons NUMERIC NOT NULL DEFAULT 0,
    owner_name TEXT DEFAULT '',
    driver_name TEXT DEFAULT '',
    driver_mobile TEXT DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT true,
    remarks TEXT DEFAULT ''
);

-- 8. INWARD TRANSACTIONS
CREATE TABLE IF NOT EXISTS inward_transactions (
    id TEXT PRIMARY KEY,
    inward_number TEXT UNIQUE NOT NULL,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
    raw_material_id TEXT NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
    quantity NUMERIC NOT NULL,
    unit TEXT NOT NULL,
    normalized_kg NUMERIC NOT NULL,
    purchase_rate NUMERIC NOT NULL,
    rate_unit TEXT NOT NULL,
    gross_amount NUMERIC NOT NULL,
    discount NUMERIC NOT NULL DEFAULT 0,
    freight_charges NUMERIC NOT NULL DEFAULT 0,
    taxable_amount NUMERIC NOT NULL,
    gst_mode TEXT NOT NULL DEFAULT 'CGST + SGST',
    tax_percent NUMERIC NOT NULL DEFAULT 0,
    cgst NUMERIC NOT NULL DEFAULT 0,
    sgst NUMERIC NOT NULL DEFAULT 0,
    igst NUMERIC NOT NULL DEFAULT 0,
    total_amount NUMERIC NOT NULL,
    challan_number TEXT DEFAULT '',
    vehicle_type TEXT NOT NULL,
    vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
    vehicle_number TEXT DEFAULT '',
    driver_name TEXT DEFAULT '',
    factory_delivery_address TEXT DEFAULT '',
    delivery_person TEXT DEFAULT '',
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 9. PURCHASE BILLS
CREATE TABLE IF NOT EXISTS purchase_bills (
    id TEXT PRIMARY KEY,
    bill_number TEXT UNIQUE NOT NULL,
    inward_id TEXT UNIQUE NOT NULL REFERENCES inward_transactions(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    due_date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
    gross_amount NUMERIC NOT NULL,
    discount NUMERIC NOT NULL DEFAULT 0,
    freight_charges NUMERIC NOT NULL DEFAULT 0,
    taxable_amount NUMERIC NOT NULL,
    gst_mode TEXT NOT NULL DEFAULT 'CGST + SGST',
    tax_percent NUMERIC NOT NULL DEFAULT 0,
    cgst NUMERIC NOT NULL DEFAULT 0,
    sgst NUMERIC NOT NULL DEFAULT 0,
    igst NUMERIC NOT NULL DEFAULT 0,
    total_amount NUMERIC NOT NULL,
    status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (status IN ('Unpaid', 'Partially Paid', 'Paid', 'Overdue')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 10. PRODUCTION TRANSACTIONS
CREATE TABLE IF NOT EXISTS production_transactions (
    id TEXT PRIMARY KEY,
    batch_number TEXT UNIQUE NOT NULL,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    raw_material_id TEXT REFERENCES raw_materials(id) ON DELETE SET NULL,
    raw_material_consumed NUMERIC DEFAULT 0,
    consumption_unit TEXT DEFAULT 'TON',
    normalized_consumed_kg NUMERIC DEFAULT 0,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    total_manufactured NUMERIC NOT NULL,
    net_good_bricks NUMERIC NOT NULL,
    damaged_rejected NUMERIC NOT NULL DEFAULT 0,
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 11. OUTWARD TRANSACTIONS
CREATE TABLE IF NOT EXISTS outward_transactions (
    id TEXT PRIMARY KEY,
    dispatch_number TEXT UNIQUE NOT NULL,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
    delivery_address_id TEXT REFERENCES party_addresses(id) ON DELETE SET NULL,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity NUMERIC NOT NULL,
    unit TEXT NOT NULL DEFAULT 'PCS',
    selling_rate NUMERIC NOT NULL,
    rate_unit TEXT NOT NULL DEFAULT 'Per Brick',
    gross_amount NUMERIC NOT NULL,
    discount NUMERIC NOT NULL DEFAULT 0,
    additional_charges NUMERIC NOT NULL DEFAULT 0, -- Loading Cost
    taxable_amount NUMERIC NOT NULL,
    gst_mode TEXT NOT NULL DEFAULT 'CGST + SGST',
    tax_percent NUMERIC NOT NULL DEFAULT 0,
    cgst NUMERIC NOT NULL DEFAULT 0,
    sgst NUMERIC NOT NULL DEFAULT 0,
    igst NUMERIC NOT NULL DEFAULT 0,
    total_amount NUMERIC NOT NULL,
    challan_number TEXT DEFAULT '',
    vehicle_type TEXT NOT NULL,
    vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
    vehicle_number TEXT DEFAULT '',
    driver_name TEXT DEFAULT '',
    delivery_person TEXT DEFAULT '',
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 12. SALES INVOICES
CREATE TABLE IF NOT EXISTS sales_invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT UNIQUE NOT NULL,
    outward_id TEXT UNIQUE NOT NULL REFERENCES outward_transactions(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    due_date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
    delivery_address_id TEXT REFERENCES party_addresses(id) ON DELETE SET NULL,
    gross_amount NUMERIC NOT NULL,
    discount NUMERIC NOT NULL DEFAULT 0,
    additional_charges NUMERIC NOT NULL DEFAULT 0, -- Loading Cost
    taxable_amount NUMERIC NOT NULL,
    gst_mode TEXT NOT NULL DEFAULT 'CGST + SGST',
    tax_percent NUMERIC NOT NULL DEFAULT 0,
    cgst NUMERIC NOT NULL DEFAULT 0,
    sgst NUMERIC NOT NULL DEFAULT 0,
    igst NUMERIC NOT NULL DEFAULT 0,
    total_amount NUMERIC NOT NULL,
    status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (status IN ('Unpaid', 'Partially Paid', 'Paid', 'Overdue')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 13. CUSTOMER PAYMENTS (RECEIPTS)
CREATE TABLE IF NOT EXISTS customer_payments (
    id TEXT PRIMARY KEY,
    receipt_number TEXT UNIQUE NOT NULL,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
    amount NUMERIC NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Bank Transfer',
    reference_number TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    allocations JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 14. SUPPLIER PAYMENTS
CREATE TABLE IF NOT EXISTS supplier_payments (
    id TEXT PRIMARY KEY,
    payment_number TEXT UNIQUE NOT NULL,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
    amount NUMERIC NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Bank Transfer',
    reference_number TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    allocations JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 15. ADJUSTMENT NOTES (DEBIT / CREDIT NOTES)
CREATE TABLE IF NOT EXISTS adjustment_notes (
    id TEXT PRIMARY KEY,
    adjustment_number TEXT UNIQUE NOT NULL,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
    adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('Credit Note', 'Debit Note', 'Round-off', 'Discount', 'Bad Debt Write-off')),
    ledger_type TEXT NOT NULL CHECK (ledger_type IN ('Receivable', 'Payable')),
    amount NUMERIC NOT NULL,
    reason TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 16. VEHICLE EXPENSES
CREATE TABLE IF NOT EXISTS vehicle_expenses (
    id TEXT PRIMARY KEY,
    vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    expense_category TEXT NOT NULL CHECK (expense_category IN ('Fuel', 'Maintenance', 'Repair', 'Driver Allowance', 'Toll', 'Insurance', 'Permit', 'RTO', 'Tyre', 'Manage', 'Other')),
    amount NUMERIC NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    vendor_name TEXT DEFAULT '',
    meter_reading NUMERIC DEFAULT 0,
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 17. STOCK ADJUSTMENTS
CREATE TABLE IF NOT EXISTS stock_adjustments (
    id TEXT PRIMARY KEY,
    adjustment_number TEXT UNIQUE NOT NULL,
    date DATE NOT NULL,
    item_type TEXT NOT NULL CHECK (item_type IN ('RawMaterial', 'Product')),
    item_id TEXT NOT NULL,
    item_name TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('Add', 'Subtract')),
    quantity NUMERIC NOT NULL,
    unit TEXT NOT NULL,
    quantity_normalized NUMERIC NOT NULL,
    reason TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 18. MACHINES (PLANT & EQUIPMENT CAPITAL REGISTER)
CREATE TABLE IF NOT EXISTS machines (
    id TEXT PRIMARY KEY,
    machine_code TEXT UNIQUE NOT NULL,
    machine_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Production Machine',
    serial_number TEXT DEFAULT '',
    manufacturer TEXT DEFAULT '',
    purchase_date DATE,
    purchase_cost NUMERIC NOT NULL DEFAULT 0,
    installation_cost NUMERIC NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Maintenance', 'Inactive')),
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 19. MACHINERY COSTS (MAINTENANCE, REPAIRS & SPARES)
CREATE TABLE IF NOT EXISTS machinery_costs (
    id TEXT PRIMARY KEY,
    machine_id TEXT NOT NULL REFERENCES machines(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    cost_category TEXT NOT NULL DEFAULT 'Maintenance',
    description TEXT NOT NULL,
    vendor_name TEXT DEFAULT '',
    amount NUMERIC NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    bill_number TEXT DEFAULT '',
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 20. LABOUR MASTER & DAILY PAYMENTS / UDHAR KHATA
CREATE TABLE IF NOT EXISTS labours (
    id TEXT PRIMARY KEY,
    labour_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    mobile TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'Worker',
    daily_wage NUMERIC NOT NULL DEFAULT 0,
    joining_date DATE,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS labour_transactions (
    id TEXT PRIMARY KEY,
    labour_id TEXT NOT NULL REFERENCES labours(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    financial_year TEXT NOT NULL,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('DAILY_PAY', 'UDHAR_GIVEN', 'UDHAR_REPAID')),
    amount NUMERIC NOT NULL DEFAULT 0,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 21. STANDALONE CUSTOMER BILLS (GENERATE BILLS)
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

-- 22. USER LOGIN LOGS
CREATE TABLE IF NOT EXISTS login_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT DEFAULT '',
    user_name TEXT NOT NULL DEFAULT '',
    user_email TEXT NOT NULL,
    ip_address TEXT DEFAULT '',
    location TEXT DEFAULT '',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    city TEXT DEFAULT '',
    region TEXT DEFAULT '',
    country TEXT DEFAULT '',
    browser TEXT DEFAULT '',
    os TEXT DEFAULT '',
    device_type TEXT DEFAULT 'Desktop',
    user_agent TEXT DEFAULT '',
    login_method TEXT DEFAULT 'Password + OTP',
    logged_in_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==============================================================================
-- INDEXES FOR MAXIMUM SEARCH & REPORT SPEED
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_parties_party_type ON parties(party_type);
CREATE INDEX IF NOT EXISTS idx_party_addresses_party_id ON party_addresses(party_id);
CREATE INDEX IF NOT EXISTS idx_inward_date ON inward_transactions(date);
CREATE INDEX IF NOT EXISTS idx_inward_party_id ON inward_transactions(party_id);
CREATE INDEX IF NOT EXISTS idx_outward_date ON outward_transactions(date);
CREATE INDEX IF NOT EXISTS idx_outward_party_id ON outward_transactions(party_id);
CREATE INDEX IF NOT EXISTS idx_production_date ON production_transactions(date);
CREATE INDEX IF NOT EXISTS idx_cust_payments_party_id ON customer_payments(party_id);
CREATE INDEX IF NOT EXISTS idx_supp_payments_party_id ON supplier_payments(party_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_expenses_vehicle_id ON vehicle_expenses(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_machines_purchase_date ON machines(purchase_date);
CREATE INDEX IF NOT EXISTS idx_machinery_costs_machine_id ON machinery_costs(machine_id);
CREATE INDEX IF NOT EXISTS idx_machinery_costs_date ON machinery_costs(date);
CREATE INDEX IF NOT EXISTS idx_labour_tx_labour_id ON labour_transactions(labour_id);
CREATE INDEX IF NOT EXISTS idx_labour_tx_date ON labour_transactions(date);
CREATE INDEX IF NOT EXISTS idx_generated_bills_date ON generated_bills(date);
CREATE INDEX IF NOT EXISTS idx_generated_bills_number ON generated_bills(bill_number);
CREATE INDEX IF NOT EXISTS idx_login_logs_logged_in_at ON login_logs(logged_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_logs_email ON login_logs(user_email);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) - ADMIN ACCESS & CLEAN DELETION
-- ==============================================================================
-- Enable RLS on all tables
ALTER TABLE business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE party_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE inward_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE outward_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE adjustment_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE machinery_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE labours ENABLE ROW LEVEL SECURITY;
ALTER TABLE labour_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE generated_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_logs ENABLE ROW LEVEL SECURITY;

-- Allow full read, insert, update, and hard delete access for authenticated / service operations
DO $$ 
DECLARE
    tbl text;
BEGIN
    FOR tbl IN 
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public' 
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "Public full access policy" ON %I;', tbl);
        EXECUTE format('CREATE POLICY "Public full access policy" ON %I FOR ALL USING (true) WITH CHECK (true);', tbl);
    END LOOP;
END $$;

-- Enable realtime replication for machinery tables
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE machines;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE machinery_costs;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE labours;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE labour_transactions;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE generated_bills;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE login_logs;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
