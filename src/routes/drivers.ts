import crypto from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { mapDriverRow, pool } from '../db.js'
import { createDriverSchema, updateDriverStatusSchema } from '../schemas.js'

export async function driverRoutes(app: FastifyInstance) {
  app.get('/api/drivers', { preHandler: [app.authenticate] }, async () => {
    const res = await pool.query(
      'SELECT * FROM drivers WHERE show_in_list = TRUE ORDER BY created_at DESC',
    )
    return { items: (res.rows as Record<string, unknown>[]).map(mapDriverRow) }
  })

  app.post('/api/drivers', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = createDriverSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'Dados do motorista inválidos.',
      })
    }

    const data = parsed.data
    const cpfValue = data.cpf.length === 11 ? data.cpf : null

    if (cpfValue) {
      const existing = await pool.query('SELECT id FROM drivers WHERE cpf = $1 LIMIT 1', [cpfValue])
      if (existing.rowCount && existing.rowCount > 0) {
        return reply.code(409).send({ error: 'Já existe um motorista cadastrado com este CPF.' })
      }
    }

    const id = crypto.randomUUID()
    const inserted = await pool.query(
      `INSERT INTO drivers (
        id, name, cpf, whatsapp, cnh, vehicle_label, status
      ) VALUES ($1, $2, $3, $4, $5, $6, 'Ativo')
      RETURNING *`,
      [id, data.name, cpfValue, data.whatsapp, data.cnh, data.vehicleLabel || 'Sem veículo vinculado'],
    )

    return reply.code(201).send({
      item: mapDriverRow(inserted.rows[0] as Record<string, unknown>),
    })
  })

  app.patch('/api/drivers/:id/status', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateDriverStatusSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Status do motorista inválido.' })
    }

    const updated = await pool.query(
      'UPDATE drivers SET status = $1 WHERE id = $2 RETURNING *',
      [parsed.data.status, id],
    )

    if (updated.rowCount === 0) {
      return reply.code(404).send({ error: 'Motorista não encontrado.' })
    }

    return reply.send({ item: mapDriverRow(updated.rows[0] as Record<string, unknown>) })
  })

  app.delete('/api/drivers/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const deleted = await pool.query('DELETE FROM drivers WHERE id = $1', [id])
    if (deleted.rowCount === 0) {
      return reply.code(404).send({ error: 'Motorista não encontrado.' })
    }
    return reply.code(204).send()
  })
}
