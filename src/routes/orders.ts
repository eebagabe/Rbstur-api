import crypto from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import {
  db,
  getNextOrderSequence,
  incrementOrderSequence,
  mapOrderRow,
} from '../db.js'
import { createOrderSchema, formatBrl, updateOrderStatusSchema } from '../schemas.js'

export async function orderRoutes(app: FastifyInstance) {
  app.get('/api/orders', { preHandler: [app.authenticate] }, async (request) => {
    const query = request.query as { search?: string; serviceType?: string }
    const rows = db
      .prepare('SELECT * FROM orders ORDER BY created_at DESC, code DESC')
      .all() as Record<string, unknown>[]

    let items = rows.map(mapOrderRow)

    if (query.serviceType && query.serviceType !== 'Todas') {
      items = items.filter((item) => item.serviceType === query.serviceType)
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim().toLowerCase()
      items = items.filter((item) =>
        [
          item.code,
          item.clientName,
          item.origin,
          item.destination,
          item.flightCode,
          item.driverName,
          item.vehicleName,
          item.vehicleShortName,
          item.notes,
        ]
          .join(' ')
          .toLowerCase()
          .includes(term),
      )
    }

    const nextSeq = getNextOrderSequence()
    const year = new Date().getFullYear()

    return {
      items,
      nextOrderCode: `OS #${year}-${String(nextSeq).padStart(4, '0')}`,
    }
  })

  app.post('/api/orders', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = createOrderSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'Dados da OS inválidos.',
      })
    }

    const data = parsed.data
    const seq = incrementOrderSequence()
    const year = new Date().getFullYear()
    const code = `#${year}-${String(seq).padStart(4, '0')}`
    const id = crypto.randomUUID()
    const now = new Date().toISOString()

    const matchedVehicle = db
      .prepare('SELECT short_name FROM vehicles WHERE LOWER(name) = LOWER(?)')
      .get(data.vehicleName) as { short_name: string } | undefined

    const vehicleShortName = matchedVehicle?.short_name || data.vehicleName
    const amountFormatted = formatBrl(data.amount)

    db.prepare(
      `INSERT INTO orders (
        id, code, service_type, status, client_name, date, time, origin, destination,
        flight_code, passengers, vehicle_name, vehicle_short_name, driver_name,
        amount, amount_formatted, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      code,
      data.serviceType,
      'Confirmada',
      data.clientName,
      data.date,
      data.time,
      data.origin,
      data.destination,
      data.flightCode.toUpperCase(),
      data.passengers,
      data.vehicleName,
      vehicleShortName,
      data.driverName,
      data.amount,
      amountFormatted,
      data.notes,
      now,
    )

    const created = db
      .prepare('SELECT * FROM orders WHERE id = ?')
      .get(id) as Record<string, unknown>

    const nextSeq = getNextOrderSequence()
    return reply.code(201).send({
      item: mapOrderRow(created),
      nextOrderCode: `OS #${year}-${String(nextSeq).padStart(4, '0')}`,
    })
  })

  app.patch('/api/orders/:id/status', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateOrderStatusSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Status de OS inválido.' })
    }

    const result = db
      .prepare('UPDATE orders SET status = ? WHERE id = ?')
      .run(parsed.data.status, id)

    if (result.changes === 0) {
      return reply.code(404).send({ error: 'OS não encontrada.' })
    }

    const updated = db
      .prepare('SELECT * FROM orders WHERE id = ?')
      .get(id) as Record<string, unknown>

    return reply.send({ item: mapOrderRow(updated) })
  })

  app.delete('/api/orders/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const result = db.prepare('DELETE FROM orders WHERE id = ?').run(id)
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'OS não encontrada.' })
    }
    return reply.code(204).send()
  })
}
