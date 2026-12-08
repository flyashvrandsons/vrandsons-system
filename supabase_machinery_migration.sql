-- ==============================================================================
-- FLYASH BRICKS ERP - MACHINERY & MAINTENANCE TABLES MIGRATION
-- Paste & Run once in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- ==============================================================================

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

CREATE INDEX IF NOT EXISTS idx_machines_purchase_date ON machines(purchase_date);
CREATE INDEX IF NOT EXISTS idx_machinery_costs_machine_id ON machinery_costs(machine_id);
CREATE INDEX IF NOT EXISTS idx_machinery_costs_date ON machinery_costs(date);

ALTER TABLE machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE machinery_costs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access policy" ON machines;
CREATE POLICY "Public full access policy" ON machines FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public full access policy" ON machinery_costs;
CREATE POLICY "Public full access policy" ON machinery_costs FOR ALL USING (true) WITH CHECK (true);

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

ALTER TABLE machines ALTER COLUMN purchase_date DROP NOT NULL;
ALTER TABLE business_settings ADD COLUMN IF NOT EXISTS machine_categories JSONB DEFAULT '["Brick Press", "Pan Mixer", "Conveyor Belt", "Loader / JCB", "Generator / DG", "Curing / Boiler", "Electrical Panel", "Other"]'::jsonb;
ALTER TABLE business_settings ADD COLUMN IF NOT EXISTS machinery_cost_categories JSONB DEFAULT '["Maintenance", "Repair", "Spare Parts", "Service", "Electrical", "Oil & Lubrication", "Overhaul", "Installation", "Other"]'::jsonb;
