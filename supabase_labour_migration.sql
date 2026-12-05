-- ==============================================================================
-- FLYASH BRICKS ERP - LABOUR MANAGEMENT (DAILY WAGE + UDHAR KHATA) MIGRATION
-- Paste & Run once in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- ==============================================================================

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

CREATE INDEX IF NOT EXISTS idx_labour_tx_labour_id ON labour_transactions(labour_id);
CREATE INDEX IF NOT EXISTS idx_labour_tx_date ON labour_transactions(date);

ALTER TABLE labours ENABLE ROW LEVEL SECURITY;
ALTER TABLE labour_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access policy" ON labours;
CREATE POLICY "Public full access policy" ON labours FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public full access policy" ON labour_transactions;
CREATE POLICY "Public full access policy" ON labour_transactions FOR ALL USING (true) WITH CHECK (true);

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
