import crypto from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { deriveShortVehicleName, mapVehicleRow, pool } from '../db.js'
import { createVehicleSchema, updateVehicleStatusSchema } from '../schemas.js'

export async function vehicleRoutes(app: FastifyInstance) {
  app.get('/api/vehicles', { preHandler: [app.authenticate] }, async () => {
    const res = await pool.query('SELECT * FROM vehicles ORDER BY created_at DESC')
    return { items: (res.rows as Record<string, unknown>[]).map(mapVehicleRow) }
  })

  app.post('/api/vehicles', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = createVehicleSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'Dados do veículo inválidos.',
      })
    }

    const data = parsed.data
    const existing = await pool.query(
      'SELECT id FROM vehicles WHERE UPPER(plate) = UPPER($1) LIMIT 1',
      [data.plate],
    )

    if (existing.rowCount && existing.rowCount > 0) {
      return reply.code(409).send({ error: 'Já existe um veículo cadastrado com esta placa.' })
    }

    const id = crypto.randomUUID()
    const shortName = deriveShortVehicleName(data.name)
    const iconType =
      data.maxPassengers >= 10 || /van|sprinter|master|ducato/i.test(data.name) ? 'van' : 'car'

    const inserted = await pool.query(
      `INSERT INTO vehicles (
        id, short_name, name, plate, max_passengers, color_year, status, icon_type
      ) VALUES ($1, $2, $3, $4, $5, $6, 'Disponível', $7)
      RETURNING *`,
      [id, shortName, data.name, data.plate, data.maxPassengers, data.colorYear || 'Padrão', iconType],
    )

    return reply.code(201).send({
      item: mapVehicleRow(inserted.rows[0] as Record<string, unknown>),
    })
  })

  app.patch('/api/vehicles/:id/status', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateVehicleStatusSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Status do veículo inválido.' })
    }

    const updated = await pool.query(
      'UPDATE vehicles SET status = $1 WHERE id = $2 RETURNING *',
      [parsed.data.status, id],
    )

    if (updated.rowCount === 0) {
      return reply.code(404).send({ error: 'Veículo não encontrado.' })
    }

    return reply.send({ item: mapVehicleRow(updated.rows[0] as Record<string, unknown>) })
  })

  app.delete('/api/vehicles/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const deleted = await pool.query('DELETE FROM vehicles WHERE id = $1', [id])
    if (deleted.rowCount === 0) {
      return reply.code(404).send({ error: 'Veículo não encontrado.' })
    }
    return reply.code(204).send()
  })
}
