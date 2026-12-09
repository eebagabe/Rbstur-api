import crypto from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { db, deriveShortVehicleName, mapVehicleRow } from '../db.js'
import { createVehicleSchema, updateVehicleStatusSchema } from '../schemas.js'

export async function vehicleRoutes(app: FastifyInstance) {
  app.get('/api/vehicles', { preHandler: [app.authenticate] }, async () => {
    const rows = db
      .prepare('SELECT * FROM vehicles ORDER BY created_at DESC')
      .all() as Record<string, unknown>[]
    return { items: rows.map(mapVehicleRow) }
  })

  app.post('/api/vehicles', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = createVehicleSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'Dados do veículo inválidos.',
      })
    }

    const data = parsed.data
    const existing = db
      .prepare('SELECT id FROM vehicles WHERE UPPER(plate) = UPPER(?)')
      .get(data.plate)

    if (existing) {
      return reply.code(409).send({ error: 'Já existe um veículo cadastrado com esta placa.' })
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const shortName = deriveShortVehicleName(data.name)
    const iconType =
      data.maxPassengers >= 10 || /van|sprinter|master|ducato/i.test(data.name) ? 'van' : 'car'

    db.prepare(
      `INSERT INTO vehicles (
        id, short_name, name, plate, max_passengers, color_year, status, icon_type, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      shortName,
      data.name,
      data.plate,
      data.maxPassengers,
      data.colorYear || 'Padrão',
      'Disponível',
      iconType,
      now,
    )

    const created = db
      .prepare('SELECT * FROM vehicles WHERE id = ?')
      .get(id) as Record<string, unknown>

    return reply.code(201).send({ item: mapVehicleRow(created) })
  })

  app.patch('/api/vehicles/:id/status', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateVehicleStatusSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Status do veículo inválido.' })
    }

    const result = db
      .prepare('UPDATE vehicles SET status = ? WHERE id = ?')
      .run(parsed.data.status, id)

    if (result.changes === 0) {
      return reply.code(404).send({ error: 'Veículo não encontrado.' })
    }

    const updated = db
      .prepare('SELECT * FROM vehicles WHERE id = ?')
      .get(id) as Record<string, unknown>

    return reply.send({ item: mapVehicleRow(updated) })
  })

  app.delete('/api/vehicles/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const result = db.prepare('DELETE FROM vehicles WHERE id = ?').run(id)
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'Veículo não encontrado.' })
    }
    return reply.code(204).send()
  })
}
