import { z } from 'zod'

export function normalizeCpf(value: string): string {
  return String(value || '').replace(/\D/g, '')
}

export function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

export const loginSchema = z.object({
  cpf: z
    .string()
    .transform(normalizeCpf)
    .refine((digits) => digits.length === 11, {
      message: 'Informe um CPF válido com 11 dígitos.',
    }),
})

export const createOrderSchema = z.object({
  serviceType: z.enum(['Transfer', 'Passeio']),
  clientName: z.string().trim().min(1, 'Informe o nome do cliente.'),
  date: z.string().trim().min(8, 'Informe a data.'),
  time: z.string().trim().min(4, 'Informe o horário.'),
  origin: z.string().trim().min(1, 'Informe o local de saída.'),
  destination: z.string().trim().min(1, 'Informe o local de chegada.'),
  flightCode: z.string().trim().optional().default(''),
  passengers: z.coerce.number().int().min(1).max(60),
  vehicleName: z.string().trim().min(1, 'Informe o veículo utilizado.'),
  driverName: z.string().trim().min(1, 'Informe o motorista condutor.'),
  amount: z.coerce.number().positive('Informe um valor maior que zero.'),
  notes: z.string().trim().optional().default(''),
})

export const updateOrderStatusSchema = z.object({
  status: z.enum(['Confirmada', 'Em rota', 'Concluída']),
})

export const createVehicleSchema = z.object({
  name: z.string().trim().min(1, 'Informe o modelo do veículo.'),
  plate: z
    .string()
    .trim()
    .min(5, 'Informe a placa do veículo.')
    .transform((v) => v.toUpperCase()),
  maxPassengers: z.coerce.number().int().min(1).max(60),
  colorYear: z.string().trim().optional().default('Padrão'),
})

export const updateVehicleStatusSchema = z.object({
  status: z.enum(['Disponível', 'Em rota']),
})

export const createDriverSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome completo.'),
  cpf: z
    .string()
    .optional()
    .default('')
    .transform(normalizeCpf)
    .refine((digits) => digits.length === 0 || digits.length === 11, {
      message: 'CPF deve conter 11 dígitos.',
    }),
  whatsapp: z.string().trim().min(8, 'Informe o WhatsApp do motorista.'),
  cnh: z.string().trim().min(5, 'Informe o número da CNH.'),
  vehicleLabel: z.string().trim().optional().default('Sem veículo vinculado'),
})

export const updateDriverStatusSchema = z.object({
  status: z.enum(['Ativo', 'Em viagem']),
})
