import { z } from 'zod'
import { TOKEN_PATTERN, UUID_PATTERN } from './token'

export type LayerName = 'visual' | 'text' | 'metadata'

export interface WatermarkRecord {
  token: string
  recipientName: string
  recipientEmail?: string
  documentLabel: string
  createdAt: string
  layersApplied: LayerName[]
  locked?: boolean
  lockMode?: 'edit' | 'open'
  version: 1
}

// Basename only: strips any path, control chars, and caps length.
export function sanitizeDocumentLabel(input: string): string {
  const base = input.split(/[\\/]/).pop() ?? ''
  return base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120) || 'document.pdf'
}

export const tokenSchema = z.string().refine(
  (v) => TOKEN_PATTERN.test(v) || UUID_PATTERN.test(v),
  { message: 'Invalid token format' },
)

export const createRecordSchema = z.object({
  token: tokenSchema,
  recipientName: z.string().min(1).max(80),
  recipientEmail: z.string().email().max(120).optional(),
  documentLabel: z.string().min(1).max(255).transform(sanitizeDocumentLabel),
  layersApplied: z.array(z.enum(['visual', 'text', 'metadata'])).min(1).max(3),
  locked: z.boolean().optional(),
  lockMode: z.enum(['edit', 'open']).optional(),
})

export type CreateRecordInput = z.infer<typeof createRecordSchema>

export function toRecord(input: CreateRecordInput): WatermarkRecord {
  return {
    token: input.token,
    recipientName: input.recipientName,
    ...(input.recipientEmail ? { recipientEmail: input.recipientEmail } : {}),
    documentLabel: input.documentLabel,
    createdAt: new Date().toISOString(),
    layersApplied: input.layersApplied,
    ...(input.locked ? { locked: true } : {}),
    ...(input.locked && input.lockMode ? { lockMode: input.lockMode } : {}),
    version: 1,
  }
}
