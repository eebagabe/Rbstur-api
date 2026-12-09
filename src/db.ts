import { Pool } from 'pg'
import { config } from './config.js'

export interface DriverRow {
  id: string
  name: string
  cpf: string | null
  whatsapp: string
  cnh: string
  vehicleLabel: string
  status: 'Ativo' | 'Em viagem'
  createdAt: string
}

export interface VehicleRow {
  id: string
  shortName: string
  name: string
  plate: string
  maxPassengers: number
  colorYear: string
  status: 'Disponível' | 'Em rota'
  iconType: 'car' | 'van'
  createdAt: string
}

export interface OrderRow {
  id: string
  code: string
  serviceType: 'Transfer' | 'Passeio'
  status: 'Confirmada' | 'Em rota' | 'Concluída'
  clientName: string
  date: string
  time: string
  origin: string
  destination: string
  flightCode: string
  passengers: number
  vehicleName: string
  vehicleShortName: string
  driverName: string
  amount: number
  amountFormatted: string
  notes: string
  createdAt: string
}

export const pool = new Pool({
  connectionString: config.databaseUrl,
})

function formatIsoDateOffset(daysOffset = 0): string {
  const date = new Date()
  date.setDate(date.getDate() + daysOffset)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function deriveShortVehicleName(modelName: string): string {
  const words = modelName.trim().split(/\s+/)
  if (words.length <= 2) return modelName.trim()
  return words.slice(1).join(' ')
}

export async function initDatabase(): Promise<void> {
  await pool.query(`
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
  `)

  await pool.query(
    `ALTER TABLE drivers ADD COLUMN IF NOT EXISTS show_in_list BOOLEAN NOT NULL DEFAULT TRUE`,
  )

  await pool.query(
    `INSERT INTO counters (key, value) VALUES ('order_seq', 1) ON CONFLICT (key) DO NOTHING`,
  )

  if (config.initialDriverCpf.length === 11) {
    await pool.query(
      `INSERT INTO drivers (id, name, cpf, whatsapp, cnh, vehicle_label, status, show_in_list)
       VALUES ($1, $2, $3, $4, $5, 'Sem veículo vinculado', 'Ativo', FALSE)
       ON CONFLICT (cpf) DO UPDATE SET show_in_list = FALSE WHERE drivers.id = 'driver-primary-cpf'`,
      [
        'driver-primary-cpf',
        config.initialDriverName,
        config.initialDriverCpf,
        config.initialDriverWhatsapp,
        config.initialDriverCnh,
      ],
    )
  }

  if (!config.seedDemoData) return

  const vehicleCount = Number((await pool.query('SELECT COUNT(*)::int AS total FROM vehicles')).rows[0]?.total || 0)
  if (vehicleCount === 0) {
    const initialVehicles = [
      ['spin-7l', 'Spin 7L', 'Chevrolet Spin 7L', 'QWE-4B21', 7, 'Prata · 2024', 'Disponível', 'car'],
      ['cronos-sedan', 'Cronos Sedan', 'Fiat Cronos Sedan', 'RBS-9F12', 4, 'Branco · 2023', 'Em rota', 'car'],
      ['duster', 'Duster', 'Renault Duster', 'MCZ-2A88', 4, 'Cinza · 2023', 'Disponível', 'car'],
      ['van-15l', 'Van 15L', 'Mercedes Sprinter 15L', 'TUR-7C40', 15, 'Branca · 2024', 'Disponível', 'van'],
    ]
    for (const v of initialVehicles) {
      await pool.query(
        `INSERT INTO vehicles (id, short_name, name, plate, max_passengers, color_year, status, icon_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO NOTHING`,
        v,
      )
    }
  }

  const driverCount = Number((await pool.query('SELECT COUNT(*)::int AS total FROM drivers')).rows[0]?.total || 0)
  if (driverCount <= 1) {
    const initialDrivers = [
      ['rafael-silva', 'Rafael Silva', null, '(82) 99812-4410', '049281736', 'Chevrolet Spin 7L (QWE-4B21)', 'Ativo'],
      ['bruno-costa', 'Bruno Costa', null, '(82) 99645-1902', '071829340', 'Fiat Cronos Sedan (RBS-9F12)', 'Em viagem'],
      ['carlos-eduardo', 'Carlos Eduardo', null, '(82) 99103-7785', '038471925', 'Mercedes Sprinter 15L (TUR-7C40)', 'Ativo'],
    ]
    for (const d of initialDrivers) {
      await pool.query(
        `INSERT INTO drivers (id, name, cpf, whatsapp, cnh, vehicle_label, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        d,
      )
    }
  }

  const orderCount = Number((await pool.query('SELECT COUNT(*)::int AS total FROM orders')).rows[0]?.total || 0)
  if (orderCount === 0) {
    const today = formatIsoDateOffset(0)
    const yesterday = formatIsoDateOffset(-1)
    const initialOrders = [
      [
        'seed-2026-0418',
        '#2026-0418',
        'Transfer',
        'Confirmada',
        'Marina Albuquerque',
        today,
        '14:30',
        'Aeroporto MCZ',
        'Hotel Best Western, Pajuçara',
        'G3 1642',
        4,
        'Chevrolet Spin 7L',
        'Spin 7L',
        'Rafael Silva',
        180,
        'R$ 180,00',
        '2 malas grandes, cadeirinha',
      ],
      [
        'seed-2026-0417',
        '#2026-0417',
        'Passeio',
        'Em rota',
        'Lucas & Camila Ferreira',
        today,
        '08:30',
        'Ponta Verde',
        'Maragogi (Piscinas Naturais)',
        '',
        2,
        'Fiat Cronos Sedan',
        'Cronos Sedan',
        'Bruno Costa',
        450,
        'R$ 450,00',
        'Retorno previsto às 16:30',
      ],
      [
        'seed-2026-0416',
        '#2026-0416',
        'Transfer',
        'Concluída',
        'Família Oliveira',
        yesterday,
        '19:15',
        'Hotel Jatiúca',
        'Aeroporto MCZ',
        'AD 4018',
        5,
        'Chevrolet Spin 7L',
        'Spin 7L',
        'Rafael Silva',
        180,
        'R$ 180,00',
        'Pagamento via Pix confirmado',
      ],
      [
        'seed-2026-0415',
        '#2026-0415',
        'Passeio',
        'Concluída',
        'Grupo Beatriz Santos',
        yesterday,
        '09:00',
        'Pajuçara',
        'Praia do Francês & Barra de São Miguel',
        '',
        8,
        'Mercedes Sprinter 15L',
        'Van 15L',
        'Carlos Eduardo',
        620,
        'R$ 620,00',
        'Parada para almoço na Barra',
      ],
    ]
    for (const o of initialOrders) {
      await pool.query(
        `INSERT INTO orders (
          id, code, service_type, status, client_name, date, time, origin, destination,
          flight_code, passengers, vehicle_name, vehicle_short_name, driver_name,
          amount, amount_formatted, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        ON CONFLICT (id) DO NOTHING`,
        o,
      )
    }
  }
}

export async function getNextOrderSequence(): Promise<number> {
  const res = await pool.query(`SELECT value FROM counters WHERE key = 'order_seq'`)
  return Number(res.rows[0]?.value ?? 1)
}

export async function consumeOrderSequence(): Promise<{ assigned: number; next: number }> {
  const res = await pool.query(
    `UPDATE counters SET value = value + 1 WHERE key = 'order_seq' RETURNING value`,
  )
  const next = Number(res.rows[0]?.value ?? 2)
  return { assigned: next - 1, next }
}

export function mapDriverRow(row: Record<string, unknown>): DriverRow {
  return {
    id: String(row.id),
    name: String(row.name),
    cpf: row.cpf ? String(row.cpf) : null,
    whatsapp: String(row.whatsapp),
    cnh: String(row.cnh),
    vehicleLabel: String(row.vehicle_label),
    status: row.status as DriverRow['status'],
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }
}

export function mapVehicleRow(row: Record<string, unknown>): VehicleRow {
  return {
    id: String(row.id),
    shortName: String(row.short_name),
    name: String(row.name),
    plate: String(row.plate),
    maxPassengers: Number(row.max_passengers),
    colorYear: String(row.color_year),
    status: row.status as VehicleRow['status'],
    iconType: row.icon_type as VehicleRow['iconType'],
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }
}

export function mapOrderRow(row: Record<string, unknown>): OrderRow {
  return {
    id: String(row.id),
    code: String(row.code),
    serviceType: row.service_type as OrderRow['serviceType'],
    status: row.status as OrderRow['status'],
    clientName: String(row.client_name),
    date: String(row.date),
    time: String(row.time),
    origin: String(row.origin),
    destination: String(row.destination),
    flightCode: String(row.flight_code),
    passengers: Number(row.passengers),
    vehicleName: String(row.vehicle_name),
    vehicleShortName: String(row.vehicle_short_name),
    driverName: String(row.driver_name),
    amount: Number(row.amount),
    amountFormatted: String(row.amount_formatted),
    notes: String(row.notes),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }
}
