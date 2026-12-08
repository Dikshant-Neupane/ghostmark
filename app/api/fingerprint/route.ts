import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sanitizeDocumentLabel, toRecord } from '@/lib/records/schema'
import { tokenSchema } from '@/lib/records/schema'
import { kvConfigured, rateLimited, saveRecord } from '@/lib/records/store'

// Backwards-compatible wrapper over POST /api/records logic.
const LegacySchema = z.object({
  watermarkId: tokenSchema,
  recipientName: z.string().min(1).max(80),
  recipientEmail: z.string().email().max(120).optional(),
  filename: z.string().min(1).max(255),
})

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    if (!kvConfigured()) {
      return NextResponse.json({ success: false, kvConfigured: false }, { status: 200 })
    }
    if (await rateLimited(request, 'records')) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
    }
    const parsed = LegacySchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.issues },
        { status: 400 },
      )
    }
    const { watermarkId, recipientName, recipientEmail, filename } = parsed.data
    const result = await saveRecord(
      toRecord({
        token: watermarkId,
        recipientName,
        recipientEmail,
        documentLabel: sanitizeDocumentLabel(filename),
        layersApplied: ['visual', 'text', 'metadata'],
      }),
    )
    if (!result.ok) {
      return NextResponse.json({ success: false, error: 'Token collision' }, { status: 409 })
    }
    return NextResponse.json({ success: true, watermarkId }, { status: 200 })
  } catch (error) {
    console.error('[fingerprint] error:', error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
