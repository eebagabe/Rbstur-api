import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from './config.js'
import { pool } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const migrationsDir = path.resolve(__dirname, '../migrations')

export async function runMigrations(): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort()

  const appliedRes = await pool.query('SELECT filename FROM schema_migrations')
  const appliedSet = new Set(
    (appliedRes.rows as Array<{ filename: string }>).map((row) => row.filename),
  )

  const newlyApplied: string[] = []

  for (const filename of files) {
    if (appliedSet.has(filename)) continue

    const sql = fs.readFileSync(path.join(migrationsDir, filename), 'utf8')
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename])
      await client.query('COMMIT')
      newlyApplied.push(filename)
      console.log(`[migrate] applied ${filename}`)
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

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

  return newlyApplied
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isDirectRun) {
  runMigrations()
    .then((applied) => {
      console.log(
        applied.length > 0
          ? `[migrate] ${applied.length} migration(s) applied.`
          : '[migrate] database is up to date.',
      )
      return pool.end()
    })
    .catch(async (err) => {
      console.error('[migrate] failed:', err)
      await pool.end()
      process.exit(1)
    })
}
