CREATE TABLE IF NOT EXISTS drivers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cpf TEXT UNIQUE,
  whatsapp TEXT NOT NULL,
  cnh TEXT NOT NULL,
  vehicle_label TEXT NOT NULL DEFAULT 'Sem veículo vinculado',
  status TEXT NOT NULL DEFAULT 'Ativo',
  show_in_list BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE drivers ADD COLUMN IF NOT EXISTS show_in_list BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  short_name TEXT NOT NULL,
  name TEXT NOT NULL,
  plate TEXT NOT NULL UNIQUE,
  max_passengers INTEGER NOT NULL,
  color_year TEXT NOT NULL DEFAULT 'Padrão',
  status TEXT NOT NULL DEFAULT 'Disponível',
  icon_type TEXT NOT NULL DEFAULT 'car',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  service_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Confirmada',
  client_name TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  flight_code TEXT NOT NULL DEFAULT '',
  passengers INTEGER NOT NULL,
  vehicle_name TEXT NOT NULL,
  vehicle_short_name TEXT NOT NULL,
  driver_name TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  amount_formatted TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS counters (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

INSERT INTO counters (key, value) VALUES ('order_seq', 1) ON CONFLICT (key) DO NOTHING;
