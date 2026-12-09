import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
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

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true })

export const db = new DatabaseSync(config.dbPath)

db.exec('PRAGMA journal_mode = WAL;')
db.exec('PRAGMA foreign_keys = ON;')

db.exec(`
  CREATE TABLE IF NOT EXISTS drivers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    cpf TEXT UNIQUE,
    whatsapp TEXT NOT NULL,
    cnh TEXT NOT NULL,
    vehicle_label TEXT NOT NULL DEFAULT 'Sem veículo vinculado',
    status TEXT NOT NULL DEFAULT 'Ativo',
    created_at TEXT NOT NULL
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
    created_at TEXT NOT NULL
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
    amount REAL NOT NULL,
    amount_formatted TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS counters (
    key TEXT PRIMARY KEY,
    value INTEGER NOT NULL
  );
`)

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

export function seedDatabase(): void {
  const now = new Date().toISOString()

  // Ensure counter exists
  db.prepare(`INSERT OR IGNORE INTO counters (key, value) VALUES ('order_seq', 419)`).run()

  // Always guarantee the authorized primary driver CPF exists
  if (config.initialDriverCpf.length === 11) {
    const existingPrimary = db
      .prepare('SELECT id FROM drivers WHERE cpf = ?')
      .get(config.initialDriverCpf) as { id: string } | undefined

    if (!existingPrimary) {
      db.prepare(
        `INSERT INTO drivers (id, name, cpf, whatsapp, cnh, vehicle_label, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        'driver-primary-cpf',
        config.initialDriverName,
        config.initialDriverCpf,
        config.initialDriverWhatsapp,
        config.initialDriverCnh,
        'Chevrolet Spin 7L (QWE-4B21)',
        'Ativo',
        now,
      )
    }
  }

  if (!config.seedDemoData) return

  const vehicleCount = (db.prepare('SELECT COUNT(*) as total FROM vehicles').get() as { total: number }).total
  if (vehicleCount === 0) {
    const insertVehicle = db.prepare(
      `INSERT OR IGNORE INTO vehicles (id, short_name, name, plate, max_passengers, color_year, status, icon_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    const initialVehicles = [
      ['spin-7l', 'Spin 7L', 'Chevrolet Spin 7L', 'QWE-4B21', 7, 'Prata · 2024', 'Disponível', 'car'],
      ['cronos-sedan', 'Cronos Sedan', 'Fiat Cronos Sedan', 'RBS-9F12', 4, 'Branco · 2023', 'Em rota', 'car'],
      ['duster', 'Duster', 'Renault Duster', 'MCZ-2A88', 4, 'Cinza · 2023', 'Disponível', 'car'],
      ['van-15l', 'Van 15L', 'Mercedes Sprinter 15L', 'TUR-7C40', 15, 'Branca · 2024', 'Disponível', 'van'],
    ]
    for (const v of initialVehicles) {
      insertVehicle.run(...v, now)
    }
  }

  const driverCount = (db.prepare('SELECT COUNT(*) as total FROM drivers').get() as { total: number }).total
  if (driverCount <= 1) {
    const insertDriver = db.prepare(
      `INSERT OR IGNORE INTO drivers (id, name, cpf, whatsapp, cnh, vehicle_label, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    const initialDrivers = [
      ['rafael-silva', 'Rafael Silva', null, '(82) 99812-4410', '049281736', 'Chevrolet Spin 7L (QWE-4B21)', 'Ativo'],
      ['bruno-costa', 'Bruno Costa', null, '(82) 99645-1902', '071829340', 'Fiat Cronos Sedan (RBS-9F12)', 'Em viagem'],
      ['carlos-eduardo', 'Carlos Eduardo', null, '(82) 99103-7785', '038471925', 'Mercedes Sprinter 15L (TUR-7C40)', 'Ativo'],
    ]
    for (const d of initialDrivers) {
      insertDriver.run(...d, now)
    }
  }

  const orderCount = (db.prepare('SELECT COUNT(*) as total FROM orders').get() as { total: number }).total
  if (orderCount === 0) {
    const today = formatIsoDateOffset(0)
    const yesterday = formatIsoDateOffset(-1)
    const insertOrder = db.prepare(
      `INSERT OR IGNORE INTO orders (
        id, code, service_type, status, client_name, date, time, origin, destination,
        flight_code, passengers, vehicle_name, vehicle_short_name, driver_name,
        amount, amount_formatted, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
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
        now,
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
        now,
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
        now,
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
        now,
      ],
    ]
    for (const o of initialOrders) {
      insertOrder.run(...o)
    }
  }
}

export function getNextOrderSequence(): number {
  const row = db.prepare(`SELECT value FROM counters WHERE key = 'order_seq'`).get() as { value: number } | undefined
  return row ? row.value : 419
}

export function incrementOrderSequence(): number {
  const current = getNextOrderSequence()
  db.prepare(`UPDATE counters SET value = ? WHERE key = 'order_seq'`).run(current + 1)
  return current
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
    createdAt: String(row.created_at),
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
    createdAt: String(row.created_at),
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
    createdAt: String(row.created_at),
  }
}
