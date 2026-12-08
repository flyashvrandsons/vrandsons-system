-- ==============================================================================
-- VR & SONS FLYASH BRICKS ERP - GENERATED BILLS TABLE MIGRATION
-- Paste & Run once in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- ==============================================================================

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

ALTER TABLE generated_bills ADD COLUMN IF NOT EXISTS round_off NUMERIC NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_generated_bills_date ON generated_bills(date);
CREATE INDEX IF NOT EXISTS idx_generated_bills_number ON generated_bills(bill_number);

ALTER TABLE generated_bills ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access policy" ON generated_bills;
CREATE POLICY "Public full access policy" ON generated_bills FOR ALL USING (true) WITH CHECK (true);

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE generated_bills;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
