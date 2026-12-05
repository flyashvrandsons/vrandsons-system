-- ==============================================================================
-- FLYASH BRICKS ERP - COMPLETE UPGRADE MIGRATION (MACHINERY + DRIVERS + TRIPS)
-- Paste & Run ONCE in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. Safe Party & Foreign Key Adjustments for Unified Items & Self-Party
ALTER TABLE parties ADD COLUMN IF NOT EXISTS is_self BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE inward_transactions DROP CONSTRAINT IF EXISTS inward_transactions_raw_material_id_fkey;
ALTER TABLE production_transactions DROP CONSTRAINT IF EXISTS production_transactions_raw_material_id_fkey;
ALTER TABLE outward_transactions DROP CONSTRAINT IF EXISTS outward_transactions_product_id_fkey;

UPDATE business_settings
SET
  product_units = '["KG", "TON", "NOS", "PCS", "Bricks"]'::jsonb,
  payment_modes = '["Credit / Pending", "Cash", "UPI", "Bank Transfer", "Cheque", "Aangadiyu", "Other"]'::jsonb
WHERE id = 'settings_default';

-- 2. Machinery & Maintenance Tables
CREATE TABLE IF NOT EXISTS machines (
    id TEXT PRIMARY KEY,
    machine_code TEXT UNIQUE NOT NULL,
    machine_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Production Machine',
    serial_number TEXT DEFAULT '',
    manufacturer TEXT DEFAULT '',
    purchase_date DATE NOT NULL,
    purchase_cost NUMERIC NOT NULL DEFAULT 0,
    installation_cost NUMERIC NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Maintenance', 'Inactive')),
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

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

-- 3. Drivers Master
CREATE TABLE IF NOT EXISTS drivers (
    id TEXT PRIMARY KEY,
    driver_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    mobile TEXT DEFAULT '',
    license_number TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    remarks TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Trip Expense Topics Master
CREATE TABLE IF NOT EXISTS trip_expense_topics (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO trip_expense_topics (id, name) VALUES
  ('tet_diesel', 'Diesel / Fuel'),
  ('tet_toll', 'Toll Tax'),
  ('tet_driver', 'Driver Allowance / Bhattha'),
  ('tet_loading', 'Loading / Unloading'),
  ('tet_rto', 'RTO / Police / Entry'),
  ('tet_repair', 'Repair / Puncture'),
  ('tet_other', 'Other')
ON CONFLICT (name) DO NOTHING;

-- 5. Unified Item Inward-Outward Trip Entries
CREATE TABLE IF NOT EXISTS trip_entries (
    id TEXT PRIMARY KEY,
    book_no TEXT NOT NULL,
    trip_no INTEGER NOT NULL,
    inward_slip_no TEXT DEFAULT '',
    outward_slip_no TEXT DEFAULT '',
    vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
    vehicle_number TEXT DEFAULT '',
    driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
    driver_name TEXT DEFAULT '',
    supplier_party_id TEXT REFERENCES parties(id) ON DELETE RESTRICT,
    inward_date DATE NOT NULL,
    item_id TEXT NOT NULL,
    item_name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'TON',
    quantity NUMERIC NOT NULL DEFAULT 0,
    inward_rate NUMERIC NOT NULL DEFAULT 0,
    loading_charges NUMERIC NOT NULL DEFAULT 0,
    inward_total NUMERIC NOT NULL DEFAULT 0,
    inward_payment_mode TEXT NOT NULL DEFAULT 'Credit / Pending',
    customer_party_id TEXT REFERENCES parties(id) ON DELETE RESTRICT,
    outward_date DATE NOT NULL,
    outward_rate NUMERIC NOT NULL DEFAULT 0,
    outward_total NUMERIC NOT NULL DEFAULT 0,
    outward_payment_mode TEXT NOT NULL DEFAULT 'Credit / Pending',
    outward_remarks TEXT DEFAULT '',
    total_expense NUMERIC NOT NULL DEFAULT 0,
    purchase_bill_id TEXT DEFAULT '',
    inward_tx_id TEXT DEFAULT '',
    sales_invoice_id TEXT DEFAULT '',
    outward_tx_id TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(book_no, trip_no)
);

-- 6. Trip Expense Line Items
CREATE TABLE IF NOT EXISTS trip_expenses (
    id TEXT PRIMARY KEY,
    trip_id TEXT NOT NULL REFERENCES trip_entries(id) ON DELETE CASCADE,
    line_no INTEGER NOT NULL DEFAULT 1,
    expense_topic TEXT NOT NULL,
    amount NUMERIC NOT NULL DEFAULT 0,
    remark TEXT DEFAULT '',
    party_id TEXT REFERENCES parties(id) ON DELETE SET NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_machines_purchase_date ON machines(purchase_date);
CREATE INDEX IF NOT EXISTS idx_machinery_costs_machine_id ON machinery_costs(machine_id);
CREATE INDEX IF NOT EXISTS idx_machinery_costs_date ON machinery_costs(date);
CREATE INDEX IF NOT EXISTS idx_trip_entries_book_trip ON trip_entries(book_no, trip_no);
CREATE INDEX IF NOT EXISTS idx_trip_entries_inward_date ON trip_entries(inward_date);
CREATE INDEX IF NOT EXISTS idx_trip_expenses_trip_id ON trip_expenses(trip_id);

-- 8. RLS Policies & Realtime
ALTER TABLE machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE machinery_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_expense_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_expenses ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE tbl text;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY['machines', 'machinery_costs', 'drivers', 'trip_expense_topics', 'trip_entries', 'trip_expenses'])
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "Public full access policy" ON %I;', tbl);
        EXECUTE format('CREATE POLICY "Public full access policy" ON %I FOR ALL USING (true) WITH CHECK (true);', tbl);
    END LOOP;
END $$;

DO $$
DECLARE tbl text;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY['machines', 'machinery_costs', 'drivers', 'trip_expense_topics', 'trip_entries', 'trip_expenses'])
    LOOP
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I;', tbl);
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
    END LOOP;
END $$;
