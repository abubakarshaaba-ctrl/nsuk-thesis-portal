CREATE TABLE IF NOT EXISTS theses (
  id SERIAL PRIMARY KEY,
  surname TEXT NOT NULL,
  first_name TEXT NOT NULL,
  other_name TEXT,
  reg_number TEXT NOT NULL UNIQUE,
  thesis_topic TEXT NOT NULL,
  supervisor_name TEXT,
  supervisor_phone TEXT,
  status TEXT NOT NULL DEFAULT 'Not Approved' CHECK (status IN ('Approved', 'Not Approved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_theses_reg_number ON theses (reg_number);
